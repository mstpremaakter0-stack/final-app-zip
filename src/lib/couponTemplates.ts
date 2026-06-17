export type CouponTemplate = {
  label: string;
  emoji: string;
  tag: 'flat' | 'percent' | 'event' | 'persona' | 'mega';
  form: {
    title: string;
    code: string;
    discount_type: 'flat' | 'percent';
    discount_value: number;
    min_order_amount: number;
    max_discount_amount?: number | null;
  };
};

const FLAT_VALUES = [10, 20, 30, 40, 50, 60, 75, 80, 100, 120, 150, 200, 250, 300, 400, 500];
const PERCENT_VALUES = [5, 10, 12, 15, 18, 20, 25, 30, 35, 40, 50, 60, 70];
const MIN_ORDERS = [0, 100, 150, 200, 250, 300, 400, 500, 750, 1000];

function build(): CouponTemplate[] {
  const t: CouponTemplate[] = [];

  FLAT_VALUES.forEach((v) => {
    MIN_ORDERS.filter((m) => m === 0 || m >= v * 3).slice(0, 3).forEach((m) => {
      t.push({
        label: `৳${v} ছাড়${m ? ` (৳${m}+)` : ''}`,
        emoji: '💸',
        tag: 'flat',
        form: { title: `৳${v} অফ${m ? ` ৳${m}+ অর্ডারে` : ''}`, code: `FLAT${v}${m ? `M${m}` : ''}`, discount_type: 'flat', discount_value: v, min_order_amount: m },
      });
    });
  });

  PERCENT_VALUES.forEach((p) => {
    MIN_ORDERS.slice(0, 4).forEach((m) => {
      t.push({
        label: `${p}% ছাড়${m ? ` (৳${m}+)` : ''}`,
        emoji: '🎯',
        tag: 'percent',
        form: { title: `${p}% অফ${m ? ` ৳${m}+ এ` : ''}`, code: `SAVE${p}${m ? `M${m}` : ''}`, discount_type: 'percent', discount_value: p, min_order_amount: m, max_discount_amount: p >= 20 ? 200 : null },
      });
    });
  });

  const events = [
    { name: 'নববর্ষ', code: 'NOBOBORSHO', v: 100, m: 500 },
    { name: 'ঈদ', code: 'EID', v: 150, m: 600 },
    { name: 'পহেলা ফাল্গুন', code: 'FALGUN', v: 80, m: 400 },
    { name: 'স্বাধীনতা দিবস', code: 'FREEDOM', v: 71, m: 300 },
    { name: 'বিজয় দিবস', code: 'VICTORY16', v: 160, m: 700 },
    { name: 'ভ্যালেন্টাইন', code: 'LOVE14', v: 140, m: 500 },
    { name: 'রমজান ইফতার', code: 'IFTAR', v: 50, m: 300 },
    { name: 'শুক্রবার বিশেষ', code: 'FRIDAY', v: 40, m: 250 },
    { name: 'বৃষ্টির দিন', code: 'RAINY', v: 30, m: 200 },
    { name: 'উইকেন্ড পার্টি', code: 'WEEKEND', v: 60, m: 400 },
  ];
  events.forEach((e) => t.push({
    label: `🎉 ${e.name}`, emoji: '🎉', tag: 'event',
    form: { title: `${e.name} স্পেশাল — ৳${e.v} অফ`, code: e.code, discount_type: 'flat', discount_value: e.v, min_order_amount: e.m },
  }));

  const personas = [
    { name: 'নতুন গ্রাহক', code: 'WELCOME', v: 100, m: 200 },
    { name: 'প্রথম অর্ডার', code: 'FIRSTORDER', v: 75, m: 150 },
    { name: 'রেফার বোনাস', code: 'REFER50', v: 50, m: 200 },
    { name: 'লয়্যাল গ্রাহক', code: 'LOYAL', v: 120, m: 500 },
    { name: 'স্টুডেন্ট অফার', code: 'STUDENT', v: 40, m: 200 },
    { name: 'বড় পরিবার', code: 'FAMILY', v: 200, m: 1000 },
    { name: 'অফিস লাঞ্চ', code: 'OFFICE', v: 60, m: 400 },
    { name: 'ডিনার ডেট', code: 'DATE', v: 100, m: 600 },
    { name: 'সকালের নাশতা', code: 'BREAKFAST', v: 25, m: 150 },
    { name: 'মধ্যরাত স্ন্যাক', code: 'MIDNIGHT', v: 30, m: 200 },
  ];
  personas.forEach((p) => t.push({
    label: `👤 ${p.name}`, emoji: '👤', tag: 'persona',
    form: { title: `${p.name} — ৳${p.v} ছাড়`, code: p.code, discount_type: 'flat', discount_value: p.v, min_order_amount: p.m },
  }));

  const mega = [
    { name: 'ফ্ল্যাশ সেল', code: 'FLASH50', p: 50, m: 300, cap: 250 },
    { name: 'মেগা ডিল', code: 'MEGA40', p: 40, m: 500, cap: 400 },
    { name: 'সুপার সেভার', code: 'SUPER30', p: 30, m: 400, cap: 300 },
    { name: 'ক্লিয়ারেন্স', code: 'CLEAR60', p: 60, m: 250, cap: 200 },
  ];
  mega.forEach((m) => t.push({
    label: `⚡ ${m.name}`, emoji: '⚡', tag: 'mega',
    form: { title: `${m.name} ${m.p}% off (max ৳${m.cap})`, code: m.code, discount_type: 'percent', discount_value: m.p, min_order_amount: m.m, max_discount_amount: m.cap },
  }));

  return t;
}

export const COUPON_TEMPLATES: CouponTemplate[] = build();
