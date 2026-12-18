'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { randomUUID, randomBytes } from 'crypto';
import {
  OWNER_USERNAME,
  checkOwnerPassword,
  clearPending2fa,
  getPending2fa,
  setPending2fa,
  clearSession,
  clientIp,
  getSession,
  hashPassword,
  requireAdmin,
  requirePerm,
  setSession,
  verifyPassword,
} from '@/lib/auth';
import { ALL_PERMS, normalizePerms } from '@/lib/permissions';
import { isOwnBlob } from '@/lib/blobHost';
import { TERMS_VERSION } from '@/lib/terms';
import { newSecret, recoveryCodes, verifyTotp } from '@/lib/totp';
import { createHash } from 'crypto';
import { VENDOR_ACTIVITIES } from '@/lib/vendor';
import { DEFAULT_COUNTRY, findCountry } from '@/lib/countries';
import { QUOTE_STATUSES, quoteItem } from '@/lib/quotes';
import {
  clearCounter,
  getCounter,
  getUsers,
  getRoles,
  saveRoles,
  getResetRequests,
  saveResetRequests,
  logActivity,
  get2fa,
  set2fa,
  getTemp,
  setTemp,
  getNotSold,
  setNotSold,
  hitCounter,
  saveUsers,
  addMessage,
  deleteMessage,
  getMessage,
  nextQuoteNumber,
  saveMessage,
  getCategories,
  getProducts,
  getSettings,
  saveCategories,
  saveProducts,
  saveSettings,
  getLeads,
  getLead,
  saveLead,
  saveLeadsBulk,
  deleteLeadRecord,
  leadIdByPhone,
  leadPhoneMap,
  kvSet,
} from '@/lib/db';
import { LEAD_STAGES, LEAD_TYPES, CONSENT, ACTIVITY_TYPES, WA_DAILY_LIMIT, normalizePhone, parseLeadRows, guessType, riyadhDay as leadDay, stageIndex } from '@/lib/leads';

// رابط يبدأ بـ http/https فقط، وإلا يُتجاهل
const link = (formData, key) => {
  const value = String(formData.get(key) || '').trim().slice(0, 300);
  if (!value) return '';
  const full = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const u = new URL(full);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch {
    return '';
  }
};

const text = (formData, key, max = 500) => String(formData.get(key) || '').trim().slice(0, max);

// يحفظ الرسالة/الطلب ثم يرسل إشعار للجوال (لو فشل الإشعار ما يأثر على الحفظ)
async function addMessageAndNotify(message) {
  await addMessage(message);
  try {
    const { pushForMessage } = await import('@/lib/push');
    await pushForMessage(message);
  } catch {}
}

// ينفذ العملية ثم يرجع للصفحة برسالة نجاح أو خطأ
// الصلاحية المطلوبة تؤخذ من المسار: /admin/<الصلاحية>/...
const SECTION_AR = {
  quotes: 'طلبات عروض الأسعار',
  leads: 'العملاء المحتملين',
  messages: 'الرسائل',
  vendors: 'الموردين',
  products: 'المنتجات',
  categories: 'الأقسام',
  searches: 'إحصائيات البحث',
  settings: 'إعدادات الموقع',
  users: 'المستخدمين والمناصب',
};
const ACTION_AR = { write: 'إضافة/تعديل', delete: 'حذف', read: 'تحديث' };

async function run(path, fn, action = 'write') {
  const section = path.split('/')[2];
  const session = await requirePerm(`${section}:${action}`);
  let error = '';
  let what = '';
  try {
    const res = await fn(session);
    if (typeof res === 'string') what = res;
  } catch (e) {
    error = e?.message || 'حدث خطأ غير متوقع';
  }
  if (!error) {
    await logActivity({
      userId: session.id,
      name: session.name,
      section,
      action,
      what: what || `${ACTION_AR[action] || action} في ${SECTION_AR[section] || section}`,
      ip: await clientIp(),
    });
  }
  revalidatePath('/', 'layout');
  redirect(error ? `${path}?error=${encodeURIComponent(error)}` : `${path}?ok=1`);
}

async function uploadImage(file) {
  if (!file || typeof file === 'string' || file.size === 0) return null;
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('رفع الصور يحتاج ربط Vercel Blob. اربطه من Storage أو استخدم رابط صورة.');
  }
  if (!file.type.startsWith('image/')) throw new Error('الملف المرفوع ليس صورة.');
  const ext = (file.name.split('.').pop() || 'jpg').replace(/[^a-zA-Z0-9]/g, '').slice(0, 5) || 'jpg';
  const { put } = await import('@vercel/blob');
  const blob = await put(`images/img-${Date.now()}.${ext}`, file, {
    access: 'public',
    addRandomSuffix: true,
  });
  return blob.url;
}

// صورة جديدة مرفوعة > رابط مكتوب > الصورة السابقة
async function resolveImage(formData, previous = '') {
  const uploaded = await uploadImage(formData.get('imageFile'));
  if (uploaded) return uploaded;
  const url = text(formData, 'imageUrl', 1000);
  if (formData.get('removeImage')) return '';
  return url || previous;
}

// ---------- الدخول ----------
const MAX_ATTEMPTS = 5; // لكل مستخدم من نفس الشبكة
const MAX_IP_ATTEMPTS = 20; // لكل الشبكة مهما تغير اسم المستخدم
const LOCK_SECONDS = 5 * 60;

export async function login(formData) {
  const username = String(formData.get('username') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');
  const ip = await clientIp();
  const key = `login-fail:${ip}:${username.slice(0, 40)}`;
  const ipKey = `login-fail-ip:${ip}`;
  if ((await getCounter(key)) >= MAX_ATTEMPTS || (await getCounter(ipKey)) >= MAX_IP_ATTEMPTS) redirect('/admin/login?error=locked');
  await new Promise((r) => setTimeout(r, 600));

  if (username === OWNER_USERNAME && checkOwnerPassword(password)) {
    await clearCounter(key);
    if (await needs2fa('owner')) {
      await setPending2fa('owner', '1');
      redirect('/admin/verify');
    }
    await setSession('owner', '1');
    await logActivity({ userId: 'owner', name: 'المالك', section: 'login', action: 'login', what: 'تسجيل دخول', ip });
    redirect(await afterLogin('/admin'));
  }
  const user = (await getUsers()).find((u) => u.username === username);
  if (user && user.active && verifyPassword(password, user.passwordHash)) {
    await clearCounter(key);
    if (await needs2fa(user.id)) {
      await setPending2fa(user.id, String(user.sessionVersion));
      redirect('/admin/verify');
    }
    await setSession(user.id, String(user.sessionVersion));
    await logActivity({ userId: user.id, name: user.name, section: 'login', action: 'login', what: 'تسجيل دخول', ip });
    redirect(await afterLogin(user.mustChangePassword ? '/admin/set-password' : '/admin'));
  }
  await logActivity({ userId: '', name: username.slice(0, 30), section: 'login', action: 'fail', what: 'محاولة دخول فاشلة', ip });
  const n = await hitCounter(key, LOCK_SECONDS);
  const nIp = await hitCounter(ipKey, LOCK_SECONDS);
  if (n >= MAX_ATTEMPTS || nIp >= MAX_IP_ATTEMPTS) redirect('/admin/login?error=locked');
  redirect(`/admin/login?error=1&left=${Math.max(0, MAX_ATTEMPTS - n)}`);
}

export async function logout() {
  await clearSession();
  redirect('/admin/login');
}

// ---------- المستخدمين والصلاحيات ----------
const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;

// سقف الصلاحيات: الموظف ما يقدر يعطي (لنفسه أو لغيره) صلاحية ما عنده، ولا يعدّل حساب صلاحياته أعلى منه
async function rolePerms(roleId) {
  const role = (await getRoles()).find((r) => r.id === roleId);
  return role ? normalizePerms(role.perms || []) : [];
}
async function userPerms(user) {
  return user.roleId ? rolePerms(user.roleId) : normalizePerms(user.perms || []);
}
function withinMine(session, perms, msg = 'ما تقدر تعطي صلاحيات أعلى من صلاحياتك.') {
  if (session.owner) return;
  if (perms.some((p) => !session.perms.includes(p))) throw new Error(msg);
}
async function guardTarget(session, user) {
  if (session.owner) return;
  if (user.id === session.id) throw new Error('ما تقدر تعدّل حسابك من هنا. اطلب من المالك.');
  withinMine(session, await userPerms(user), 'صلاحيات هذا الحساب أعلى من صلاحياتك.');
}
// يحذف مفاتيح الدخول (البصمة/الوجه) عند إعادة تعيين الحساب أو إيقافه
async function clearPasskeys(userId) {
  const { getPasskeys, savePasskeys, setPasskeyOwner } = await import('@/lib/db');
  const list = await getPasskeys(userId);
  for (const k of list) await setPasskeyOwner(k.id, '');
  if (list.length) await savePasskeys(userId, []);
}

function permsFrom(formData) {
  return ALL_PERMS.filter((p) => formData.get(`perm_${p}`));
}

async function roleFrom(formData) {
  const roleId = text(formData, 'roleId', 60);
  if (!roleId) throw new Error('اختر المنصب.');
  if (!(await getRoles()).some((r) => r.id === roleId)) throw new Error('المنصب غير موجود.');
  return roleId;
}

export async function addUser(formData) {
  await run('/admin/users', async (session) => {
    const name = text(formData, 'name', 80);
    const username = text(formData, 'username', 30).toLowerCase();
    const password = String(formData.get('password') || '');
    if (!name) throw new Error('اسم الموظف مطلوب.');
    if (!USERNAME_RE.test(username)) throw new Error('اسم المستخدم من 3 إلى 30 حرف إنجليزي أو رقم بدون مسافات.');
    if (username === OWNER_USERNAME) throw new Error('اسم المستخدم هذا محجوز.');
    if (password.length < 8) throw new Error('كلمة المرور لازم تكون 8 أحرف على الأقل.');
    const users = await getUsers();
    if (users.some((u) => u.username === username)) throw new Error('اسم المستخدم مستخدم من قبل.');
    const newRole = await roleFrom(formData);
    withinMine(session, await rolePerms(newRole));
    users.push({
      id: randomUUID(),
      name,
      username,
      passwordHash: hashPassword(password),
      roleId: newRole,
      perms: [],
      mustChangePassword: true,
      active: true,
      sessionVersion: 1,
      created: new Date().toISOString(),
    });
    await saveUsers(users);
    return `إضافة مستخدم: ${name} (${username})`;
  });
}

export async function updateUser(formData) {
  await run('/admin/users', async (session) => {
    const id = text(formData, 'id', 60);
    const users = await getUsers();
    const user = users.find((u) => u.id === id);
    if (!user) throw new Error('المستخدم غير موجود.');
    await guardTarget(session, user);
    const name = text(formData, 'name', 80);
    if (!name) throw new Error('اسم الموظف مطلوب.');
    const password = String(formData.get('password') || '');
    const wasActive = user.active;
    user.name = name;
    const roleId = await roleFrom(formData);
    withinMine(session, await rolePerms(roleId));
    user.roleId = roleId;
    user.perms = [];
    user.active = Boolean(formData.get('active'));
    if (password) {
      if (password.length < 8) throw new Error('كلمة المرور لازم تكون 8 أحرف على الأقل.');
      user.passwordHash = hashPassword(password);
      user.mustChangePassword = true; // كلمة مؤقتة: يغيرها الموظف أول ما يدخل
    }
    // تغيير كلمة المرور أو الإيقاف يسجّل خروج المستخدم من كل أجهزته
    if (password || (wasActive && !user.active)) {
      user.sessionVersion = (user.sessionVersion || 1) + 1;
      await clearPasskeys(user.id);
    }
    await saveUsers(users);
    return `تعديل المستخدم: ${name}${password ? ' (كلمة مرور مؤقتة جديدة)' : ''}${wasActive && !user.active ? ' (إيقاف الحساب)' : ''}`;
  });
}

export async function deleteUser(formData) {
  await run('/admin/users', async (session) => {
    const id = text(formData, 'id', 60);
    const users = await getUsers();
    const gone = users.find((u) => u.id === id);
    if (gone) {
      await guardTarget(session, gone);
      await clearPasskeys(gone.id);
    }
    await saveUsers(users.filter((u) => u.id !== id));
    return `حذف المستخدم: ${gone?.name || id}`;
  }, 'delete');
}

// ---------- المناصب ----------
export async function saveRoleAction(formData) {
  const id = text(formData, 'id', 60);
  let newId = '';
  await run('/admin/users/roles', async (session) => {
    const name = text(formData, 'name', 60);
    if (!name) throw new Error('اسم المنصب مطلوب.');
    const perms = normalizePerms(permsFrom(formData));
    withinMine(session, perms);
    const roles = await getRoles();
    if (roles.some((r) => r.name === name && r.id !== id)) throw new Error('فيه منصب بنفس الاسم.');
    if (id) {
      const role = roles.find((r) => r.id === id);
      if (!role) throw new Error('المنصب غير موجود.');
      withinMine(session, normalizePerms(role.perms || []), 'صلاحيات هذا المنصب أعلى من صلاحياتك.');
      role.name = name;
      role.perms = perms;
    } else {
      newId = randomUUID();
      roles.push({ id: newId, name, perms, created: new Date().toISOString() });
    }
    await saveRoles(roles);
  });
}

export async function deleteRoleAction(formData) {
  await run('/admin/users/roles', async (session) => {
    const id = text(formData, 'id', 60);
    withinMine(session, await rolePerms(id), 'صلاحيات هذا المنصب أعلى من صلاحياتك.');
    const users = await getUsers();
    const n = users.filter((u) => u.roleId === id).length;
    if (n) throw new Error('لا يمكن حذف منصب مرتبط بمستخدمين. انقلهم لمنصب ثاني أولاً.');
    await saveRoles((await getRoles()).filter((r) => r.id !== id));
  }, 'delete');
}

// بعد الدخول بكلمة المرور: نعرض تفعيل البصمة/الوجه على هذا الجهاز (إلا إذا فعّله أو اختار "لاحقاً")
async function afterLogin(next) {
  // أول دخول (تغيير كلمة المرور) نخليه يكمل أول، ونعرض البصمة في الدخول اللي بعده
  if (next !== '/admin') return next;
  const store = await cookies();
  if (store.get('pk-device')?.value) return next;
  return `/admin/passkey?next=${encodeURIComponent(next)}`;
}

// ---------- التحقق بخطوتين ----------
async function needs2fa(id) {
  if (id === 'owner' && process.env.ADMIN_2FA_OFF === '1') return false; // مخرج طوارئ للمالك من Vercel
  const t = await get2fa(id);
  return Boolean(t?.enabled);
}

const hashCode = (c) => createHash('sha256').update(String(c).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');

export async function verify2faAction(formData) {
  const pending = await getPending2fa();
  if (!pending) redirect('/admin/login?error=expired');
  const tries = await hitCounter(`2fa-fail:${pending.id}`, 300);
  if (tries > 6) {
    await clearPending2fa();
    redirect('/admin/login?error=locked');
  }
  const code = String(formData.get('code') || '').trim();
  const t = await get2fa(pending.id);
  let ok = t?.enabled && verifyTotp(t.secret, code);
  if (!ok && t?.recovery?.length) {
    const h = hashCode(code);
    if (t.recovery.includes(h)) {
      ok = true;
      await set2fa(pending.id, { ...t, recovery: t.recovery.filter((x) => x !== h) });
    }
  }
  if (!ok) redirect(`/admin/verify?error=${encodeURIComponent('الرمز غير صحيح.')}`);
  await clearCounter(`2fa-fail:${pending.id}`);
  await clearPending2fa();
  await setSession(pending.id, pending.version);
  const users = pending.id === 'owner' ? [] : await getUsers();
  const user = users.find((u) => u.id === pending.id);
  await logActivity({ userId: pending.id, name: user?.name || 'المالك', section: 'login', action: 'login', what: 'تسجيل دخول (بالتحقق بخطوتين)', ip: await clientIp() });
  redirect(await afterLogin(user?.mustChangePassword ? '/admin/set-password' : '/admin'));
}

export async function start2faAction() {
  const session = await requireAdmin();
  await setTemp(`2fa-setup:${session.id}`, { secret: newSecret() }, 900);
  redirect('/admin/account?setup2fa=1');
}

export async function confirm2faAction(formData) {
  const session = await requireAdmin();
  const setup = await getTemp(`2fa-setup:${session.id}`);
  if (!setup) redirect(`/admin/account?error=${encodeURIComponent('انتهت مهلة الإعداد، ابدأ من جديد.')}`);
  if (!verifyTotp(setup.secret, formData.get('code'))) redirect(`/admin/account?setup2fa=1&error=${encodeURIComponent('الرمز غير صحيح.')}`);
  const codes = recoveryCodes();
  await set2fa(session.id, { enabled: true, secret: setup.secret, recovery: codes.map(hashCode), since: new Date().toISOString() });
  await setTemp(`2fa-setup:${session.id}`, null);
  await setTemp(`2fa-show:${session.id}`, codes, 600);
  await logActivity({ userId: session.id, name: session.name, section: 'security', action: 'write', what: 'تفعيل التحقق بخطوتين', ip: await clientIp() });
  redirect('/admin/account?codes=1');
}

export async function disable2faAction(formData) {
  const session = await requireAdmin();
  const t = await get2fa(session.id);
  if (!t?.enabled || !verifyTotp(t.secret, formData.get('code'))) redirect(`/admin/account?error=${encodeURIComponent('الرمز غير صحيح.')}`);
  await set2fa(session.id, null);
  await logActivity({ userId: session.id, name: session.name, section: 'security', action: 'delete', what: 'إيقاف التحقق بخطوتين', ip: await clientIp() });
  redirect('/admin/account?ok=1');
}

// المالك يقدر يلغي التحقق بخطوتين لموظف ضاع جواله
export async function reset2faForUser(formData) {
  return run('/admin/users', async (session) => {
    const id = text(formData, 'id', 60);
    const u = (await getUsers()).find((x) => x.id === id);
    if (!u) throw new Error('المستخدم غير موجود.');
    await guardTarget(session, u);
    await set2fa(id, null);
    return `إلغاء التحقق بخطوتين للمستخدم: ${u?.name || id}`;
  });
}

// ---------- كلمة المرور أول دخول ----------
export async function setFirstPassword(formData) {
  const session = await requireAdmin();
  const next = String(formData.get('next') || '');
  const confirm = String(formData.get('confirm') || '');
  let error = '';
  if (session.owner) redirect('/admin');
  if (next.length < 8) error = 'كلمة المرور الجديدة لازم تكون 8 أحرف على الأقل.';
  else if (next !== confirm) error = 'كلمتا المرور غير متطابقتين.';
  else {
    const users = await getUsers();
    const user = users.find((u) => u.id === session.id);
    if (!user) error = 'المستخدم غير موجود.';
    else if (verifyPassword(next, user.passwordHash)) error = 'اختر كلمة مرور غير المؤقتة.';
    else {
      user.passwordHash = hashPassword(next);
      user.mustChangePassword = false;
      user.sessionVersion = (user.sessionVersion || 1) + 1;
      await saveUsers(users);
      await setSession(user.id, String(user.sessionVersion));
    }
  }
  redirect(error ? `/admin/set-password?error=${encodeURIComponent(error)}` : '/admin?welcome=1');
}

// ---------- الموافقة على الشروط والأحكام ----------
export async function acceptTermsAction(formData) {
  const session = await requireAdmin();
  if (session.owner) redirect('/admin');
  if (!formData.get('agree')) redirect(`/admin/terms?error=${encodeURIComponent('لازم توافق على الشروط والأحكام عشان تكمل.')}`);
  const users = await getUsers();
  const user = users.find((u) => u.id === session.id);
  if (user) {
    user.termsAccepted = { version: TERMS_VERSION, date: new Date().toISOString(), ip: await clientIp() };
    await saveUsers(users);
  }
  redirect('/admin');
}

// ---------- طلب إعادة تعيين كلمة المرور ----------
export async function requestPasswordReset(formData) {
  const username = String(formData.get('username') || '').trim().toLowerCase().slice(0, 30);
  const note = String(formData.get('note') || '').trim().slice(0, 200);
  const ip = await clientIp();
  // حد للطلبات من نفس الجهاز
  if ((await hitCounter(`reset-req:${ip}`, 3600)) <= 5 && username) {
    const user = (await getUsers()).find((u) => u.username === username && u.active);
    if (user) {
      const list = (await getResetRequests()).filter((r) => r.userId !== user.id);
      list.unshift({ id: randomUUID(), userId: user.id, username: user.username, name: user.name, note, date: new Date().toISOString() });
      await saveResetRequests(list.slice(0, 50));
    }
  }
  // نفس الرد دائماً عشان ما ينكشف وجود اسم المستخدم
  redirect('/admin/forgot?sent=1');
}

export async function resolveResetAction(formData) {
  await run('/admin/users', async (session) => {
    const reqId = text(formData, 'reqId', 60);
    const password = String(formData.get('password') || '');
    const list = await getResetRequests();
    const req = list.find((r) => r.id === reqId);
    if (!req) throw new Error('الطلب غير موجود.');
    if (!formData.get('ignore')) {
      if (password.length < 8) throw new Error('كلمة المرور لازم تكون 8 أحرف على الأقل.');
      const users = await getUsers();
      const user = users.find((u) => u.id === req.userId);
      if (!user) throw new Error('المستخدم غير موجود.');
      await guardTarget(session, user);
      user.passwordHash = hashPassword(password);
      user.mustChangePassword = true;
      user.sessionVersion = (user.sessionVersion || 1) + 1;
      await clearPasskeys(user.id);
      await saveUsers(users);
    }
    await saveResetRequests(list.filter((r) => r.id !== reqId));
  });
}

export async function changeOwnPassword(formData) {
  const session = await requireAdmin();
  let error = '';
  if (session.owner) {
    error = 'كلمة مرور المالك تتغير من إعدادات Vercel (ADMIN_PASSWORD).';
  } else {
    const users = await getUsers();
    const user = users.find((u) => u.id === session.id);
    const current = String(formData.get('current') || '');
    const next = String(formData.get('next') || '');
    if (!user || !verifyPassword(current, user.passwordHash)) error = 'كلمة المرور الحالية غير صحيحة.';
    else if (next.length < 8) error = 'كلمة المرور الجديدة لازم تكون 8 أحرف على الأقل.';
    else if (next !== String(formData.get('confirm') || '')) error = 'كلمتا المرور غير متطابقتين.';
    else {
      user.passwordHash = hashPassword(next);
      user.sessionVersion = (user.sessionVersion || 1) + 1;
      await saveUsers(users);
      await setSession(user.id, String(user.sessionVersion));
    }
  }
  redirect(error ? `/admin/account?error=${encodeURIComponent(error)}` : '/admin/account?ok=1');
}

// ---------- الإعدادات ----------
export async function saveSettingsAction(formData) {
  // يُسجَّل في سجل النشاط عن طريق run
  await run('/admin/settings', async () => {
    const current = await getSettings();
    const color = text(formData, 'primaryColor', 7);
    await saveSettings({
      ...current,
      retainMessages: Math.max(0, Math.min(120, Number(formData.get('retainMessages')) || 0)),
      retainQuotes: Math.max(0, Math.min(120, Number(formData.get('retainQuotes')) || 0)),
      retainVendors: Math.max(0, Math.min(120, Number(formData.get('retainVendors')) || 0)),
      retainDataRequests: Math.max(0, Math.min(120, Number(formData.get('retainDataRequests')) || 0)),
      siteName: text(formData, 'siteName', 80) || current.siteName,
      tagline: text(formData, 'tagline', 160),
      heroTitle: text(formData, 'heroTitle', 160),
      heroText: text(formData, 'heroText', 400),
      about: text(formData, 'about', 2000),
      phone: text(formData, 'phone', 30),
      whatsapp: text(formData, 'whatsapp', 30).replace(/[^0-9]/g, ''),
      email: text(formData, 'email', 120),
      address: text(formData, 'address', 200),
      primaryColor: /^#[0-9a-fA-F]{6}$/.test(color) ? color : current.primaryColor,
      logo: await resolveImage(formData, current.logo),
      instagram: link(formData, 'instagram'),
      x: link(formData, 'x'),
      tiktok: link(formData, 'tiktok'),
      snapchat: link(formData, 'snapchat'),
      facebook: link(formData, 'facebook'),
      youtube: link(formData, 'youtube'),
      linkedin: link(formData, 'linkedin'),
      telegram: link(formData, 'telegram'),
      values: text(formData, 'values', 2000),
      services: text(formData, 'services', 2000),
      brands: text(formData, 'brands', 2000),
      partners: text(formData, 'partners', 2000),
      payments: text(formData, 'payments', 1000),
      taglineEn: text(formData, 'taglineEn', 160),
      heroTitleEn: text(formData, 'heroTitleEn', 160),
      heroTextEn: text(formData, 'heroTextEn', 400),
      aboutEn: text(formData, 'aboutEn', 2000),
      valuesEn: text(formData, 'valuesEn', 2000),
      servicesEn: text(formData, 'servicesEn', 2000),
      addressEn: text(formData, 'addressEn', 200),
      legalName: text(formData, 'legalName', 150),
      legalNameEn: text(formData, 'legalNameEn', 150),
      crNumber: text(formData, 'crNumber', 20).replace(/[^0-9]/g, ''),
      vatNumber: text(formData, 'vatNumber', 20).replace(/[^0-9]/g, ''),
      googleVerification: text(formData, 'googleVerification', 200).replace(/^.*content=["']?([^"'\s>]+).*$/i, '$1').replace(/[^A-Za-z0-9_\-]/g, ''),
      gaId: text(formData, 'gaId', 30).toUpperCase().replace(/[^A-Z0-9-]/g, ''),
      metaPixelId: text(formData, 'metaPixelId', 30).replace(/\D/g, ''),
      metaVerification: (text(formData, 'metaVerification', 300).match(/content=["']([^"']+)["']/)?.[1] || text(formData, 'metaVerification', 300)).trim(),
    });
  });
}

// ---------- الكتالوج ----------
// يحفظ رابط الكتالوج بعد رفعه من المتصفح (الرابط لازم يكون من تخزين Vercel Blob)
export async function saveCatalogAction(url) {
  await requirePerm('settings:write');
  let u;
  try {
    u = new URL(String(url));
  } catch {
    return { error: 'رابط غير صالح.' };
  }
  if (!isOwnBlob(u.href) || !u.pathname.toLowerCase().endsWith('.pdf')) {
    return { error: 'رابط غير صالح.' };
  }
  const current = await getSettings();
  await saveSettings({ ...current, catalogUrl: u.href });
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function removeCatalogAction() {
  await requirePerm('settings:write');
  const current = await getSettings();
  await saveSettings({ ...current, catalogUrl: '' });
  revalidatePath('/', 'layout');
  return { ok: true };
}

// ---------- الأقسام ----------
export async function addCategory(formData) {
  await run('/admin/categories', async () => {
    const name = text(formData, 'name', 100);
    if (!name) throw new Error('اسم القسم مطلوب.');
    const list = await getCategories();
    list.push({
      id: randomUUID(),
      name,
      description: text(formData, 'description', 400),
      image: await resolveImage(formData),
    });
    await saveCategories(list);
    return `إضافة قسم: ${name}`;
  });
}

export async function updateCategory(formData) {
  await run('/admin/categories', async () => {
    const id = text(formData, 'id', 60);
    const name = text(formData, 'name', 100);
    if (!name) throw new Error('اسم القسم مطلوب.');
    const list = await getCategories();
    const item = list.find((c) => c.id === id);
    if (!item) throw new Error('القسم غير موجود.');
    item.name = name;
    item.description = text(formData, 'description', 400);
    item.image = await resolveImage(formData, item.image);
    await saveCategories(list);
    return `تعديل القسم: ${name}`;
  });
}

export async function deleteCategory(formData) {
  await run('/admin/categories', async () => {
    const id = text(formData, 'id', 60);
    const products = await getProducts();
    if (products.some((p) => p.categoryId === id)) {
      throw new Error('لا يمكن حذف قسم فيه منتجات. احذف منتجاته أو انقلها أولاً.');
    }
    const list = await getCategories();
    const gone = list.find((c) => c.id === id);
    await saveCategories(list.filter((c) => c.id !== id));
    return `حذف القسم: ${gone?.name || id}`;
  }, 'delete');
}

// ---------- المنتجات ----------
function productFields(formData) {
  return {
    name: text(formData, 'name', 140),
    categoryId: text(formData, 'categoryId', 60),
    short: text(formData, 'short', 200),
    nameAr: text(formData, 'nameAr', 140),
    description: text(formData, 'description', 4000),
    price: text(formData, 'price', 40),
    brand: text(formData, 'brand', 80),
    keywords: text(formData, 'keywords', 300),
    unit: text(formData, 'unit', 20) || 'حبة',
    featured: Boolean(formData.get('featured')),
  };
}

export async function addProduct(formData) {
  await run('/admin/products', async () => {
    const fields = productFields(formData);
    if (!fields.name) throw new Error('اسم المنتج مطلوب.');
    if (!fields.categoryId) throw new Error('اختر قسماً للمنتج.');
    const list = await getProducts();
    list.unshift({ id: randomUUID(), ...fields, image: await resolveImage(formData) });
    await saveProducts(list);
    return `إضافة منتج: ${fields.name}`;
  });
}

export async function updateProduct(formData) {
  await run('/admin/products', async () => {
    const id = text(formData, 'id', 60);
    const fields = productFields(formData);
    if (!fields.name) throw new Error('اسم المنتج مطلوب.');
    const list = await getProducts();
    const item = list.find((p) => p.id === id);
    if (!item) throw new Error('المنتج غير موجود.');
    const before = { ...item };
    Object.assign(item, fields, { image: await resolveImage(formData, item.image) });
    await saveProducts(list);
    const changed = ['name', 'price', 'categoryId', 'short', 'description', 'brand', 'keywords', 'featured', 'image'].filter((k) => String(before[k] ?? '') !== String(item[k] ?? ''));
    return `تعديل المنتج: ${fields.name}${changed.length ? ` (${changed.join('، ')})` : ''}`;
  });
}

export async function deleteProduct(formData) {
  await run('/admin/products', async () => {
    const id = text(formData, 'id', 60);
    const list = await getProducts();
    const gone = list.find((p) => p.id === id);
    await saveProducts(list.filter((p) => p.id !== id));
    return `حذف المنتج: ${gone?.name || id}`;
  }, 'delete');
}

// ---------- الرسائل ----------
// ---------- إدارة طلبات عروض الأسعار ----------
export async function updateQuoteStatus(formData) {
  const id = text(formData, 'id', 60);
  await run(`/admin/quotes/${id}`, async () => {
    const quote = await getMessage(id);
    if (!quote || quote.type !== 'quote') throw new Error('الطلب غير موجود.');
    const status = text(formData, 'status', 20);
    if (!QUOTE_STATUSES.some((st) => st.key === status)) throw new Error('حالة غير صحيحة.');
    quote.status = status;
    quote.statusNote = text(formData, 'statusNote', 1000);
    quote.updatedBy = (await getSession())?.name || '';
    quote.updated = new Date().toISOString();
    if (!quote.number) quote.number = await nextQuoteNumber();
    await saveMessage(quote);
    return `تحديث حالة الطلب ${quote.number} إلى: ${QUOTE_STATUSES.find((st) => st.key === status)?.ar || status}`;
  });
}

// نقل الطلب بين مراحل البايب لاين (سحب وإفلات) — بدون تحويل صفحة
export async function moveQuoteStatus(id, status) {
  const session = await requirePerm('quotes:write');
  id = String(id || '').slice(0, 60);
  status = String(status || '').slice(0, 20);
  if (!QUOTE_STATUSES.some((st) => st.key === status)) return { ok: false, error: 'حالة غير صحيحة.' };
  const quote = await getMessage(id);
  if (!quote || quote.type !== 'quote') return { ok: false, error: 'الطلب غير موجود.' };
  const from = quote.status || 'new';
  if (from === status) return { ok: true };
  quote.status = status;
  quote.updatedBy = session?.name || '';
  quote.updated = new Date().toISOString();
  if (!quote.number) quote.number = await nextQuoteNumber();
  await saveMessage(quote);
  const ar = (k) => QUOTE_STATUSES.find((st) => st.key === k)?.ar || k;
  await logActivity({
    userId: session.id,
    name: session.name,
    section: 'quotes',
    action: 'write',
    what: `نقل الطلب ${quote.number} من «${ar(from)}» إلى «${ar(status)}»`,
    ip: await clientIp(),
  });
  revalidatePath('/admin/quotes');
  revalidatePath(`/admin/quotes/${id}`);
  return { ok: true, number: quote.number };
}

export async function deleteQuoteAction(formData) {
  await run('/admin/quotes', async () => {
    const m = await getMessage(text(formData, 'id', 60));
    await deleteMessage(text(formData, 'id', 60));
    return `حذف طلب عرض السعر ${m?.number || ''} (${m?.name || ''})`;
  }, 'delete');
}

export async function deleteVendorAction(formData) {
  await run('/admin/vendors', async () => {
    await deleteMessage(text(formData, 'id', 60));
  }, 'delete');
}

// تعليم رسالة أو تسجيل مورد كـ "تمت المعالجة" (أو إرجاعه)
export async function markHandledAction(formData) {
  const section = text(formData, 'section', 20) === 'vendors' ? 'vendors' : 'messages';
  const session = await requirePerm(`${section}:read`);
  const id = text(formData, 'id', 60);
  const m = await getMessage(id);
  if (m) {
    const handled = formData.get('handled') === '1';
    await saveMessage({ ...m, handled, handledBy: handled ? session.name : '', handledAt: handled ? new Date().toISOString() : '' });
  }
  revalidatePath('/admin', 'layout');
  redirect(`/admin/${section}`);
}

export async function deleteMessageAction(formData) {
  await run('/admin/messages', async () => {
    await deleteMessage(text(formData, 'id', 60));
  }, 'delete');
}

// حد للنماذج العامة: لكل جهاز بالساعة، وحد إجمالي باليوم (يحمي من الإغراق برسائل مزعجة)
async function formLimited(name, perHour) {
  const ip = await clientIp();
  if ((await hitCounter(`rl:${name}:${ip}`, 3600)) > perHour) return true;
  const day = new Date().toISOString().slice(0, 10);
  return (await hitCounter(`rl:forms:${day}`, 86400)) > 400;
}

// طلب عرض سعر لعدة منتجات (من سلة الموقع)
export async function submitQuote(input) {
  const data = input && typeof input === 'object' ? input : {};
  if (data.website) return { ok: true };
  const clean = (v, max) => String(v ?? '').trim().slice(0, max);
  const name = clean(data.name, 100);
  const phone = clean(data.phone, 30);
  if (data.consent !== true) return { error: 'consent' };
  if (!name || !phone) return { error: 'missing' };
  const products = await getProducts();
  const byId = new Map(products.map((p) => [p.id, p]));
  const items = (Array.isArray(data.items) ? data.items : [])
    .slice(0, 300)
    .map((i) => {
      const p = byId.get(String(i?.id || ''));
      const qty = Math.max(1, Math.min(100000, Math.floor(Number(i?.qty) || 1)));
      return p ? quoteItem(p, qty) : null;
    })
    .filter(Boolean);
  if (!items.length) return { error: 'empty' };
  if (await formLimited('quote', 10)) return { error: 'failed' };
  try {
    let number = '';
    try {
      number = await nextQuoteNumber();
    } catch {}
    await addMessageAndNotify({
      id: randomUUID(),
      type: 'quote',
      number,
      status: 'new',
      source: 'website',
      token: randomBytes(16).toString('base64url'),
      name,
      phone,
      email: clean(data.email, 120),
      company: clean(data.company, 120),
      message: clean(data.notes, 2000),
      items,
      date: new Date().toISOString(),
    });
    try { await linkLeadToQuote(phone, number); } catch {}
  } catch {
    return { error: 'failed' };
  }
  return { ok: true };
}

// يدمج مفتاح الدولة مع رقم الجوال: +966 5XXXXXXXX
function vendorPhone(formData) {
  const digits = text(formData, 'phone', 20).replace(/[^0-9]/g, '').replace(/^0+/, '');
  if (!digits) return '';
  const country = findCountry(text(formData, 'phoneCountry', 4)) || findCountry(DEFAULT_COUNTRY);
  return `+${country.code} ${digits}`;
}

// نموذج تسجيل الموردين
export async function submitVendor(formData) {
  if (formData.get('website_hp')) redirect('/vendor-registration?ok=1');
  const company = text(formData, 'company', 150);
  const firstName = text(formData, 'firstName', 60);
  const lastName = text(formData, 'lastName', 60);
  const email = text(formData, 'email', 120);
  const cr = text(formData, 'cr', 30);
  const activity = text(formData, 'activity', 120);
  let ok = Boolean(
    formData.get('consent') === 'yes' &&
    company && firstName && lastName && cr && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
      VENDOR_ACTIVITIES.some((a) => a.key === activity)
  );
  if (ok && (await formLimited('vendor', 5))) ok = false;
  if (ok) {
    try {
      await addMessageAndNotify({
        id: randomUUID(),
        type: 'vendor',
        name: `${firstName} ${lastName}`,
        phone: vendorPhone(formData),
        email,
        company,
        vendor: { cr, activity },
        message: '',
        date: new Date().toISOString(),
      });
    } catch {
      ok = false;
    }
  }
  redirect(ok ? '/vendor-registration?ok=1' : '/vendor-registration?error=1');
}

// نموذج "تواصل معنا" العام
export async function sendMessage(formData) {
  // حقل مخفي لصد الروبوتات
  if (formData.get('website')) redirect('/contact?ok=1');
  const name = text(formData, 'name', 100);
  const phone = text(formData, 'phone', 30);
  const body = text(formData, 'message', 2000);
  let error = '';
  if (formData.get('consent') !== 'yes') {
    error = 'فضلاً وافق على سياسة الخصوصية قبل الإرسال.';
  } else if (!name || !phone || !body) {
    error = 'فضلاً عبّئ الاسم ورقم الجوال والرسالة.';
  } else if (await formLimited('contact', 10)) {
    error = 'وصلت الحد المسموح من الرسائل. حاول بعد ساعة.';
  } else {
    try {
      await addMessageAndNotify({
        id: randomUUID(),
        name,
        phone,
        email: text(formData, 'email', 120),
        product: text(formData, 'product', 140),
        message: body,
        date: new Date().toISOString(),
      });
    } catch {
      error = 'تعذر إرسال الرسالة حالياً. حاول لاحقاً.';
    }
  }
  redirect(error ? `/contact?error=${encodeURIComponent(error)}` : '/contact?ok=1');
}

// ---------- مسح إحصائيات البحث (للمالك فقط) ----------
export async function clearSearchStatsAction(formData) {
  const session = await requireAdmin();
  if (!session.owner) redirect('/admin/searches');
  if (formData.get('confirm') !== 'yes') redirect(`/admin/searches?error=${encodeURIComponent('أكّد المسح أولاً.')}`);
  const { clearSearchData } = await import('@/lib/db');
  const n = await clearSearchData();
  await logActivity({ userId: session.id, name: session.name, section: 'searches', action: 'delete', what: `مسح إحصائيات البحث (${n} عنصر)`, ip: await clientIp() });
  revalidatePath('/admin/searches');
  redirect('/admin/searches?cleared=1');
}

// ---------- مرادفات البحث ----------
export async function saveSynonymsAction(formData) {
  await run('/admin/searches', async () => {
    const current = await getSettings();
    await saveSettings({ ...current, searchSynonyms: text(formData, 'searchSynonyms', 5000) });
  });
}

// ---------- "منتج لا نبيعه" لكلمات البحث بدون نتيجة ----------
export async function requestNotSoldAction(formData) {
  const session = await requirePerm('searches:write');
  const key = text(formData, 'key', 120);
  const label = text(formData, 'label', 80);
  const note = text(formData, 'note', 200);
  const back = text(formData, 'back', 200) || '/admin/searches';
  if (key) {
    const now = new Date().toISOString();
    await setNotSold(key, {
      label,
      note,
      by: session.id,
      byName: session.name,
      at: now,
      // المالك يعتمد مباشرة، والباقي يحتاج موافقته
      status: session.owner ? 'approved' : 'pending',
      ...(session.owner ? { approvedAt: now, approvedBy: session.name } : {}),
    });
  }
  revalidatePath('/admin/searches');
  redirect(back.startsWith('/admin/searches') ? back : '/admin/searches');
}

export async function decideNotSoldAction(formData) {
  const session = await requireAdmin();
  if (!session.owner) redirect('/admin?denied=1');
  const key = text(formData, 'key', 120);
  const decision = text(formData, 'decision', 10);
  const back = text(formData, 'back', 200) || '/admin/searches';
  const all = await getNotSold();
  const item = all[key];
  if (item) {
    if (decision === 'approve') await setNotSold(key, { ...item, status: 'approved', approvedAt: new Date().toISOString(), approvedBy: session.name });
    else await setNotSold(key, null);
  }
  revalidatePath('/admin/searches');
  redirect(back.startsWith('/admin/searches') ? back : '/admin/searches');
}

// ---------- النسخ الاحتياطي اليدوي (للمالك) ----------
export async function backupNowAction() {
  const session = await requireAdmin();
  if (!session.owner) redirect('/admin?denied=1');
  let error = '';
  try {
    const { createBackup } = await import('@/lib/backup');
    const r = await createBackup(session.name);
    await logActivity({ userId: session.id, name: session.name, section: 'backup', action: 'write', what: `نسخة احتياطية يدوية (${r.keys} عنصر)`, ip: await clientIp() });
  } catch (e) {
    error = e?.message || 'حدث خطأ غير متوقع';
  }
  redirect(error ? `/admin/backups?error=${encodeURIComponent(error)}` : '/admin/backups?ok=1');
}

// حذف مفتاح مرور (جهاز) من حساب المستخدم
export async function removePasskeyAction(formData) {
  const session = await requireAdmin();
  const id = text(formData, 'id', 300);
  const { getPasskeys, savePasskeys, setPasskeyOwner } = await import('@/lib/db');
  const list = await getPasskeys(session.id);
  const gone = list.find((k) => k.id === id);
  if (gone) {
    await savePasskeys(session.id, list.filter((k) => k.id !== id));
    await setPasskeyOwner(id, '');
    await logActivity({ userId: session.id, name: session.name, section: 'security', action: 'delete', what: `حذف مفتاح مرور: ${gone.name}`, ip: await clientIp() });
  }
  redirect('/admin/account?ok=1');
}

// ---------- طلبات أصحاب البيانات (نظام حماية البيانات الشخصية) ----------
const DR_TYPES = ['access', 'correct', 'delete', 'withdraw'];
export async function submitDataRequest(formData) {
  if (formData.get('website')) redirect('/data-request?ok=1');
  const ip = await clientIp();
  if ((await hitCounter(`dr:${ip}`, 3600)) > 5) redirect(`/data-request?error=${encodeURIComponent('محاولات كثيرة، حاول لاحقاً.')}`);
  const name = text(formData, 'name', 100);
  const phone = text(formData, 'phone', 30);
  const requestType = text(formData, 'requestType', 20);
  if (formData.get('consent') !== 'yes' || !name || !phone || !DR_TYPES.includes(requestType)) {
    redirect(`/data-request?error=${encodeURIComponent('فضلاً عبّئ الحقول المطلوبة ووافق على سياسة الخصوصية.')}`);
  }
  const now = new Date();
  await addMessageAndNotify({
    id: randomUUID(),
    type: 'datarequest',
    name,
    phone,
    email: text(formData, 'email', 120),
    requestType,
    details: text(formData, 'details', 1500),
    status: 'new',
    date: now.toISOString(),
    due: new Date(now.getTime() + 30 * 86400000).toISOString(),
  });
  redirect('/data-request?ok=1');
}

export async function updateDataRequest(formData) {
  await run('/admin/messages/requests', async () => {
    const m = await getMessage(text(formData, 'id', 60));
    if (!m || m.type !== 'datarequest') throw new Error('الطلب غير موجود.');
    const status = text(formData, 'status', 20);
    if (!['new', 'progress', 'done', 'rejected'].includes(status)) throw new Error('حالة غير صحيحة.');
    const session = await getSession();
    await saveMessage({ ...m, status, note: text(formData, 'note', 1000), handledBy: session?.name || '', handledAt: new Date().toISOString(), handled: status === 'done' || status === 'rejected' });
    return `تحديث طلب بيانات شخصية (${m.name}) إلى: ${status}`;
  }, 'read');
}

export async function addDataRequestManual(formData) {
  await run('/admin/messages/requests', async () => {
    const name = text(formData, 'name', 100);
    const requestType = text(formData, 'requestType', 20);
    if (!name || !DR_TYPES.includes(requestType)) throw new Error('فضلاً عبّئ الاسم ونوع الطلب.');
    const d = new Date(`${text(formData, 'received', 10)}T12:00:00+03:00`);
    const date = Number.isNaN(d.getTime()) || d.getTime() > Date.now() ? new Date() : d;
    await addMessageAndNotify({
      id: randomUUID(),
      type: 'datarequest',
      source: 'email',
      name,
      phone: text(formData, 'phone', 30),
      email: text(formData, 'email', 120),
      requestType,
      details: text(formData, 'details', 1500),
      status: 'new',
      date: date.toISOString(),
      due: new Date(date.getTime() + 30 * 86400000).toISOString(),
    });
    return `إضافة طلب بيانات شخصية وصل بالبريد (${name})`;
  });
}

// طلب عرض سعر عبر الواتساب: نحفظه ونرجّع رابط مستند الطلب
export async function createWhatsappQuote(input) {
  try {
    const ip = await clientIp();
    if ((await hitCounter(`wa-quote:${ip}`, 3600)) > 20) return { error: 'limit' };
    if ((await hitCounter(`rl:forms:${new Date().toISOString().slice(0, 10)}`, 86400)) > 400) return { error: 'limit' };
    const products = await getProducts();
    const byId = new Map(products.map((p) => [p.id, p]));
    const items = (Array.isArray(input?.items) ? input.items : [])
      .slice(0, 300)
      .map((i) => {
        const p = byId.get(String(i?.id || ''));
        const qty = Math.max(1, Math.min(100000, Math.floor(Number(i?.qty) || 1)));
        return p ? quoteItem(p, qty) : null;
      })
      .filter(Boolean);
    if (!items.length) return { error: 'empty' };
    let number = '';
    try {
      number = await nextQuoteNumber();
    } catch {}
    const token = randomBytes(16).toString('base64url');
    await addMessageAndNotify({ id: randomUUID(), type: 'quote', number, status: 'new', source: 'whatsapp', token, name: '', phone: '', items, date: new Date().toISOString() });
    return { ok: true, number, url: `https://pexon.sa/q/${token}` };
  } catch {
    return { error: 'failed' };
  }
}


// ======================= العملاء المحتملين =======================
const LEAD_ACT_MAX = 200;
const okKey = (list, v, d) => (list.some((x) => x.key === v) ? v : d);
const cleanDay = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');

function leadActivity(type, note, by) {
  return { id: randomUUID().slice(0, 8), type, note: String(note || '').slice(0, 2000), by: by || '', at: new Date().toISOString() };
}
function pushAct(lead, act) {
  lead.activities = [act, ...(lead.activities || [])].slice(0, LEAD_ACT_MAX);
  if (['call', 'whatsapp', 'email', 'meeting'].includes(act.type)) lead.lastContact = act.at;
}

function leadFields(formData) {
  return {
    name: text(formData, 'name', 100),
    company: text(formData, 'company', 150),
    phone: normalizePhone(text(formData, 'phone', 40)),
    email: text(formData, 'email', 120),
    city: text(formData, 'city', 60),
    type: okKey(LEAD_TYPES, text(formData, 'type', 20), 'contractor'),
    source: text(formData, 'source', 100),
    consent: okKey(CONSENT, text(formData, 'consent', 10), 'unknown'),
    stage: okKey(LEAD_STAGES, text(formData, 'stage', 20), 'new'),
    nextFollowUp: cleanDay(text(formData, 'nextFollowUp', 10)),
    notes: text(formData, 'notes', 3000),
  };
}

async function leadLog(session, what) {
  await logActivity({ userId: session.id, name: session.name, section: 'leads', action: 'write', what, ip: await clientIp() });
}

export async function createLead(formData) {
  const session = await requirePerm('leads:write');
  const f = leadFields(formData);
  if (!f.phone && !f.name && !f.company) redirect('/admin/leads/new?error=' + encodeURIComponent('اكتب الاسم أو الشركة ورقم الجوال.'));
  if (f.phone) {
    const dup = await leadIdByPhone(f.phone);
    if (dup) redirect(`/admin/leads/${dup}?error=` + encodeURIComponent('الرقم موجود قبل، هذا العميل.'));
  }
  const now = new Date().toISOString();
  const lead = { id: randomUUID(), ...f, owner: session.name, created: now, updated: now, activities: [] };
  pushAct(lead, leadActivity('system', 'أُضيف العميل', session.name));
  await saveLead(lead);
  await leadLog(session, `إضافة عميل محتمل (${lead.id.slice(0, 6)})`);
  revalidatePath('/admin/leads');
  redirect(`/admin/leads/${lead.id}?ok=1`);
}

export async function updateLead(formData) {
  const session = await requirePerm('leads:write');
  const id = text(formData, 'id', 60);
  const lead = await getLead(id);
  if (!lead) redirect('/admin/leads?error=' + encodeURIComponent('العميل غير موجود.'));
  const f = leadFields(formData);
  if (!f.phone && text(formData, 'keepPhone', 2)) f.phone = lead.phone || '';
  if (f.phone && f.phone !== lead.phone) {
    const dup = await leadIdByPhone(f.phone);
    if (dup && dup !== id) redirect(`/admin/leads/${id}?error=` + encodeURIComponent('الرقم مسجّل لعميل ثاني.'));
  }
  const oldPhone = lead.phone;
  const changes = [];
  if (f.stage !== lead.stage) changes.push(`المرحلة: ${LEAD_STAGES.find((x) => x.key === f.stage)?.ar}`);
  if (f.consent !== lead.consent) changes.push(`الموافقة: ${CONSENT.find((x) => x.key === f.consent)?.ar}`);
  if (f.nextFollowUp !== (lead.nextFollowUp || '')) changes.push(f.nextFollowUp ? `موعد المتابعة: ${f.nextFollowUp}` : 'إلغاء موعد المتابعة');
  Object.assign(lead, f, { updated: new Date().toISOString() });
  if (changes.length) pushAct(lead, leadActivity('system', changes.join('، '), session.name));
  await saveLead(lead, oldPhone);
  await leadLog(session, `تعديل عميل محتمل (${lead.id.slice(0, 6)})`);
  revalidatePath('/admin/leads');
  redirect(`/admin/leads/${id}?ok=1`);
}

export async function deleteLead(formData) {
  const session = await requirePerm('leads:delete');
  const lead = await getLead(text(formData, 'id', 60));
  if (lead) {
    await deleteLeadRecord(lead);
    await logActivity({ userId: session.id, name: session.name, section: 'leads', action: 'delete', what: `حذف عميل محتمل (${lead.id.slice(0, 6)})`, ip: await clientIp() });
  }
  revalidatePath('/admin/leads');
  redirect('/admin/leads?ok=1');
}

// استيراد من Excel (لصق) أو ملف CSV
export async function importLeads(formData) {
  const session = await requirePerm('leads:write');
  let raw = String(formData.get('rows') || '');
  const file = formData.get('file');
  if (file && typeof file !== 'string' && file.size) {
    if (file.size > 10 * 1024 * 1024) redirect('/admin/leads/import?error=' + encodeURIComponent('الملف أكبر من 10 ميقا.'));
    let fileText = '';
    if (/\.xlsx$/i.test(file.name || '')) {
      try {
        const { xlsxToText } = await import('@/lib/xlsx');
        fileText = xlsxToText(Buffer.from(await file.arrayBuffer()));
      } catch {
        redirect('/admin/leads/import?error=' + encodeURIComponent('ما قدرنا نقرأ ملف Excel. احفظه كـ CSV أو انسخ الأعمدة والصقها.'));
      }
    } else if (/\.xls$/i.test(file.name || '')) {
      redirect('/admin/leads/import?error=' + encodeURIComponent('صيغة xls القديمة غير مدعومة. احفظ الملف بصيغة xlsx أو CSV.'));
    } else {
      fileText = await file.text();
    }
    raw = (raw ? raw + '\n' : '') + fileText;
  }
  const rows = parseLeadRows(raw).slice(0, 10000);
  if (!rows.length) redirect('/admin/leads/import?error=' + encodeURIComponent('ما لقينا بيانات. الصق الأعمدة من Excel أو ارفع ملف CSV.'));
  const defType = text(formData, 'type', 20);
  const source = text(formData, 'source', 100);
  const city = text(formData, 'city', 60);
  const existing = await leadPhoneMap();
  const seen = new Set();
  let dup = 0, bad = 0;
  const now = new Date().toISOString();
  const batch = randomUUID().slice(0, 8);
  const out = [];
  for (const r of rows) {
    const phone = normalizePhone(r.phone);
    if (!phone) { bad++; continue; }
    if (existing.has(phone) || seen.has(phone)) { dup++; continue; }
    seen.add(phone);
    const type = LEAD_TYPES.some((x) => x.key === defType) ? defType : guessType(`${r.type || ''} ${r.company || ''}`);
    const lead = {
      id: randomUUID(),
      name: String(r.name || '').slice(0, 100),
      company: String(r.company || '').slice(0, 150),
      phone,
      email: String(r.email || '').slice(0, 120),
      city: String(r.city || city || '').slice(0, 60),
      type,
      source,
      consent: 'unknown',
      stage: 'new',
      nextFollowUp: '',
      notes: String(r.notes || '').slice(0, 3000),
      owner: session.name,
      batch,
      created: now,
      updated: now,
      activities: [leadActivity('system', `استيراد${source ? ` (${source})` : ''}`, session.name)],
    };
    out.push(lead);
  }
  if (out.length) await saveLeadsBulk(out);
  await leadLog(session, `استيراد ${out.length} عميل محتمل${dup ? ` (${dup} مكرر)` : ''}`);
  revalidatePath('/admin/leads');
  redirect(`/admin/leads?imported=${out.length}&dup=${dup}&bad=${bad}`);
}

// تغيير اسم مصدر الداتا لكل العملاء اللي عندهم نفس المصدر (للمالك فقط)
export async function relabelLeadSource(formData) {
  const session = await requirePerm('leads:write');
  if (!session.owner) redirect('/admin/leads?error=' + encodeURIComponent('هذي الخاصية للمالك فقط.'));
  const from = text(formData, 'from', 100);
  const to = text(formData, 'to', 100);
  if (!from || !to) redirect('/admin/leads?error=' + encodeURIComponent('اختر المصدر الحالي واكتب الاسم الجديد.'));
  const all = await getLeads();
  const hit = all.filter((l) => (from === '__none' ? !l.source : l.source === from));
  const now = new Date().toISOString();
  for (const l of hit) {
    l.source = to;
    l.updated = now;
    pushAct(l, leadActivity('system', `مصدر الداتا: ${to}`, session.name));
  }
  if (hit.length) await saveLeadsBulk(hit);
  await leadLog(session, `تغيير مصدر ${hit.length} عميل إلى «${to}»`);
  revalidatePath('/admin/leads');
  redirect(`/admin/leads?view=list&src=${encodeURIComponent(to)}&ok=1`);
}

// نقل بين المراحل من البايب لاين (بدون تحويل صفحة)
export async function moveLeadStage(id, stage) {
  const session = await requirePerm('leads:write');
  if (!LEAD_STAGES.some((s) => s.key === stage)) return { ok: false, error: 'bad' };
  const lead = await getLead(String(id || '').slice(0, 60));
  if (!lead) return { ok: false, error: 'missing' };
  if (lead.stage === stage) return { ok: true };
  const from = lead.stage;
  lead.stage = stage;
  lead.updated = new Date().toISOString();
  pushAct(lead, leadActivity('system', `نقل من «${LEAD_STAGES.find((x) => x.key === from)?.ar}» إلى «${LEAD_STAGES.find((x) => x.key === stage)?.ar}»`, session.name));
  await saveLead(lead);
  revalidatePath('/admin/leads');
  return { ok: true };
}

// تسجيل تواصل أو ملاحظة + موعد المتابعة القادم
export async function addLeadActivity(input) {
  const session = await requirePerm('leads:write');
  const d = input && typeof input === 'object' ? input : {};
  const lead = await getLead(String(d.id || '').slice(0, 60));
  if (!lead) return { ok: false, error: 'missing' };
  const type = ACTIVITY_TYPES.some((x) => x.key === d.type) && d.type !== 'system' ? d.type : 'note';
  const note = String(d.note || '').trim().slice(0, 2000);
  if (!note && type === 'note' && d.next === undefined) return { ok: false, error: 'empty' };
  if (type !== 'note' || note) pushAct(lead, leadActivity(type, note, session.name));
  if (d.next !== undefined) lead.nextFollowUp = cleanDay(d.next);
  if (['call', 'whatsapp', 'email', 'meeting'].includes(type) && lead.stage === 'new') lead.stage = 'contacted';
  if (d.consent && CONSENT.some((x) => x.key === d.consent)) lead.consent = d.consent;
  lead.updated = new Date().toISOString();
  await saveLead(lead);
  revalidatePath(`/admin/leads/${lead.id}`);
  revalidatePath('/admin/leads');
  return { ok: true, lead };
}

// يُسجَّل لما يضغط زر الواتساب: عداد يومي لحماية الرقم
export async function logLeadWhatsapp(id) {
  const session = await requirePerm('leads:write');
  const lead = await getLead(String(id || '').slice(0, 60));
  if (!lead) return { ok: false };
  if (lead.consent === 'no') return { ok: false, error: 'optout' };
  const key = `lead-wa:${leadDay()}`;
  const count = await hitCounter(key, 2 * 86400);
  pushAct(lead, leadActivity('whatsapp', 'فتح محادثة واتساب', session.name));
  if (lead.stage === 'new') lead.stage = 'contacted';
  lead.updated = new Date().toISOString();
  await saveLead(lead);
  revalidatePath('/admin/leads');
  return { ok: true, count, limit: WA_DAILY_LIMIT };
}

// لما يطلب عميل محتمل عرض سعر من الموقع بنفس رقمه: ننقله لمرحلة "طلب عرض سعر"
async function linkLeadToQuote(phoneRaw, number) {
  const phone = normalizePhone(phoneRaw);
  if (!phone) return;
  const id = await leadIdByPhone(phone);
  if (!id) return;
  const lead = await getLead(id);
  if (!lead) return;
  pushAct(lead, leadActivity('system', `طلب عرض سعر من الموقع ${number || ''}`.trim(), 'الموقع'));
  if (stageIndex(lead.stage) < stageIndex('quote') || lead.stage === 'lost') lead.stage = 'quote';
  lead.updated = new Date().toISOString();
  await saveLead(lead);
}

// حذف دفعة استيراد كاملة (مثلاً لو الملف فيه أغلاط)
export async function deleteLeadBatch(formData) {
  const session = await requirePerm('leads:delete');
  const key = text(formData, 'batch', 60);
  if (!key) redirect('/admin/leads/import');
  const all = await getLeads();
  const isImport = (l) => (l.activities || []).some((a) => a.type === 'system' && String(a.note || '').startsWith('استيراد'));
  const list = all.filter((l) => (l.batch ? l.batch === key : `t:${l.created}` === key && isImport(l)));
  for (const l of list) await deleteLeadRecord(l);
  await logActivity({ userId: session.id, name: session.name, section: 'leads', action: 'delete', what: `حذف دفعة استيراد (${list.length} عميل)`, ip: await clientIp() });
  revalidatePath('/admin/leads');
  redirect(`/admin/leads/import?deleted=${list.length}`);
}

// صفحة الموردين: تسجيل إن الشخص شاف الموردين الجدد (عشان تختفي النقطة)
export async function markVendorsSeenAction() {
  const session = await requirePerm('vendors');
  await kvSet(`seen:vendors:${session.id}`, new Date().toISOString());
  return true;
}
