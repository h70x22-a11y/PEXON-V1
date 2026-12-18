'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { markVendorsSeenAction } from '@/app/actions';

// أول ما تنفتح صفحة الموردين: نسجل إن الشخص شافها، ونحدّث القائمة عشان تختفي النقطة الزرقاء
export default function MarkVendorsSeen() {
  const router = useRouter();
  useEffect(() => {
    let done = false;
    markVendorsSeenAction()
      .then(() => {
        if (!done) router.refresh();
      })
      .catch(() => {});
    return () => {
      done = true;
    };
  }, [router]);
  return null;
}
