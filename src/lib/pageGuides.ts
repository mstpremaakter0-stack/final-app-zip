/**
 * Centralized guide content for hub-tab combos.
 * Keeps copy consistent and easy to translate later.
 */
import type { GuideStep } from '@/components/PageGuide';

export type GuideEntry = { title: string; steps: GuideStep[]; outcomes: string[] };

export const GUIDES: Record<string, GuideEntry> = {
  // ===== Finance =====
  'finance:cash': {
    title: '💵 Cash Register কীভাবে use করবেন?',
    steps: [
      { title: 'Shift open করুন', detail: 'দিন শুরুতে opening cash amount দিয়ে নতুন shift খুলুন।' },
      { title: 'বিক্রি record হবে automatic', detail: 'POS / QR থেকে প্রতিটা order এর payment এই shift-এ যোগ হবে।' },
      { title: 'দিন শেষে close করুন', detail: 'Actual cash count দিয়ে shift close করুন — variance দেখাবে।' },
    ],
    outcomes: [
      'Expected vs actual cash এর difference সাথে সাথে ধরা পড়বে',
      'প্রতিটা payment method (Cash/bKash/Nagad/Card) আলাদা track হবে',
      'দিন শেষে সম্পূর্ণ shift report পাবেন',
    ],
  },
  'finance:tips': {
    title: '❤️ Tips কীভাবে track করবেন?',
    steps: [
      { title: 'Customer tip দিলে staff assign করুন', detail: 'Order বা POS sale-এ tip যোগ হলে কোন staff পাবে select করুন।' },
      { title: 'Daily summary দেখুন', detail: 'কোন staff কত tip পেয়েছে — তারিখ অনুযায়ী।' },
    ],
    outcomes: [
      'Staff-wise tip distribution স্বচ্ছ',
      'Salary-র সাথে tip add করার সময় ভুল হবে না',
    ],
  },
  'finance:reports': {
    title: '📅 দৈনিক রিপোর্ট',
    steps: [
      { title: 'রিপোর্ট auto-generate হয়', detail: 'প্রতি রাত ১১:৫৯ এ system নিজে দিনের সব sale + cash hisab বানায়।' },
      { title: 'Email এ পাবেন', detail: 'Setup করা email-এ summary চলে যাবে।' },
      { title: 'যেকোনো দিনের রিপোর্ট দেখুন', detail: 'তারিখ select করে পুরনো দিনের হিসাবও পাবেন।' },
    ],
    outcomes: [
      'প্রতিদিনের grand total এক view-এ',
      'POS + QR order আলাদা breakdown',
      'Cash variance থাকলে highlight হবে',
    ],
  },

  // ===== Bookings =====
  'bookings:preorders': {
    title: '📅 Pre-Orders কীভাবে কাজ করে?',
    steps: [
      { title: 'Customer advance order দেয়', detail: 'QR menu থেকে customer scheduled time দিয়ে order place করে।' },
      { title: 'Confirm / reject করুন', detail: 'নতুন pre-order এলে notification পাবেন — accept বা cancel করুন।' },
      { title: 'Pickup time এ ready রাখুন', detail: 'Kitchen-এ আগেই KOT print হবে — customer এসে নিয়ে যাবে।' },
    ],
    outcomes: [
      'Walk-in rush কমবে — কাজ আগেই plan করা যাবে',
      'Customer pickup code দিয়ে দ্রুত নিতে পারবে',
      'Advance payment নিলে no-show-এর ঝুঁকি কম',
    ],
  },
  'bookings:reservations': {
    title: '🪑 Reservations কীভাবে handle করবেন?',
    steps: [
      { title: 'Customer table book করে', detail: 'Public reservation link থেকে party size + time দিয়ে book করে।' },
      { title: 'Confirm করে table assign করুন', detail: 'Available table দেখে assign করুন — duplicate booking হবে না।' },
      { title: 'Customer এলে seated mark করুন', detail: 'Status update করলে table free / occupied auto track হবে।' },
    ],
    outcomes: [
      'Peak hour-এ table conflict হবে না',
      'Advance payment নিলে cancellation কম',
      'কতজন customer expected আজ — এক view-এ',
    ],
  },

  // ===== Stock & Cost =====
  'stock:inventory': {
    title: '📦 Inventory কীভাবে manage করবেন?',
    steps: [
      { title: 'Ingredient list বানান', detail: 'প্রতিটা raw material (চাল, তেল, মুরগি ইত্যাদি) unit + cost সহ add করুন।' },
      { title: 'Low stock alert set করুন', detail: 'প্রতিটা item-এর জন্য minimum quantity দিন — কম হলে warning পাবেন।' },
      { title: 'Recipe link করুন', detail: 'Recipes tab থেকে menu item-এর সাথে ingredient যোগ করুন — order হলে auto কমবে।' },
    ],
    outcomes: [
      'Stock শেষ হওয়ার আগেই alert পাবেন',
      'Ingredient cost track হবে — actual food cost বুঝতে পারবেন',
      'কোন item বেশি use হচ্ছে — data পাবেন',
    ],
  },
  'stock:expenses': {
    title: '🧾 Expenses কীভাবে log করবেন?',
    steps: [
      { title: 'নতুন expense add করুন', detail: 'Category (Rent/Utility/Supplier ইত্যাদি), amount, vendor, date দিন।' },
      { title: 'Receipt upload করুন (optional)', detail: 'প্রমাণ হিসাবে বিল-এর photo রাখতে পারেন।' },
      { title: 'মাসিক summary দেখুন', detail: 'Category-wise breakdown — কোথায় বেশি খরচ হচ্ছে।' },
    ],
    outcomes: [
      'প্রকৃত profit calculation সম্ভব হবে',
      'Tax / audit এর সময় সব record এক জায়গায়',
      'Cost cutting decision data দিয়ে নিতে পারবেন',
    ],
  },

  // ===== Menu & Tables =====
  'menu:menu': {
    title: '🍽️ Menu কীভাবে manage করবেন?',
    steps: [
      { title: 'Item add করুন', detail: 'নাম, ছবি, price, category দিন। বাংলা নামও add করতে পারেন।' },
      { title: 'Hot deal / available toggle করুন', detail: 'Out of stock হলে toggle off — customer order করতে পারবে না।' },
      { title: 'Meal period + weather tag দিন', detail: 'Breakfast / Lunch / বৃষ্টির দিনের জন্য suggestion smart হবে।' },
    ],
    outcomes: [
      'QR scan করলে customer সাথে সাথে updated menu দেখবে',
      'Hot deal item highlight হবে — বেশি বিক্রি হবে',
      'Weather + time অনুযায়ী AI suggestion দেবে',
    ],
  },
  'menu:tables': {
    title: '🪑 Tables & QR setup',
    steps: [
      { title: 'Table number add করুন', detail: 'প্রতিটা physical table-এর জন্য একটা entry বানান।' },
      { title: 'QR code print করুন', detail: 'প্রতিটা table-এর unique QR download করে print করে রাখুন।' },
      { title: 'Customer scan → order', detail: 'Customer QR scan করলেই menu খুলবে — table number auto detect।' },
    ],
    outcomes: [
      'Waiter ছাড়াই customer order দিতে পারবে',
      'কোন table থেকে order এসেছে — সাথে সাথে জানা যাবে',
      'Service speed অনেক বাড়বে',
    ],
  },
  'menu:recipes': {
    title: '🥘 Recipe কেন বানাবেন?',
    steps: [
      { title: 'Menu item select করুন', detail: 'কোন dish-এর recipe বানাবেন বেছে নিন।' },
      { title: 'Ingredients + quantity দিন', detail: 'Inventory থেকে item বেছে কতটুকু লাগে দিন (যেমন: চিকেন ২৫০g)।' },
      { title: 'Save করুন', detail: 'এরপর order এলে inventory automatic deduct হবে।' },
    ],
    outcomes: [
      'Manual stock update লাগবে না',
      'Real food cost per item জানতে পারবেন',
      'Wastage / theft ধরা সহজ হবে',
    ],
  },

  // ===== Marketing =====
  'marketing:spins': {
    title: '🎰 Spin Wheel কীভাবে use করবেন?',
    steps: [
      { title: 'Prize template বানান', detail: 'কী কী prize দেবেন (Free item, % discount, points) + winning weight set করুন।' },
      { title: 'Customer order শেষে spin পায়', detail: 'Eligible customer-কে spin button দেখাবে।' },
      { title: 'Winner list track করুন', detail: 'কে কী জিতেছে — দেখতে পাবেন, claim verify করতে পারবেন।' },
    ],
    outcomes: [
      'Customer ফিরে আসবে prize redeem করতে',
      'Social media-তে শেয়ার বাড়বে',
      'Engagement + repeat visit বাড়বে',
    ],
  },
  'marketing:upsell': {
    title: '⚡ Upsell Rules',
    steps: [
      { title: 'Rule বানান', detail: 'যেমন: "বার্গার অর্ডার করলে কোক suggest করো"।' },
      { title: 'Discount option দিন (optional)', detail: 'Combo দিলে ১০% off দিতে পারেন।' },
      { title: 'Active করুন', detail: 'Customer cart-এ trigger item add করলে suggestion popup আসবে।' },
    ],
    outcomes: [
      'Average order value বাড়বে',
      'Slow-moving item বেশি বিক্রি হবে',
    ],
  },
  'marketing:loyalty': {
    title: '🪙 Loyalty Offers',
    steps: [
      { title: 'Offer বানান', detail: 'Title, discount %, min order amount, validity দিন।' },
      { title: 'Active করুন', detail: 'Customer eligible হলে checkout-এ apply হবে।' },
    ],
    outcomes: [
      'Repeat customer-কে reward দিতে পারবেন',
      'Specific offer দিয়ে নির্দিষ্ট সময়ে sale বাড়াতে পারবেন',
    ],
  },
  'marketing:memberships': {
    title: '👑 Membership Tier',
    steps: [
      { title: 'Tier বানান', detail: 'যেমন Silver / Gold / Platinum — discount % + perks দিন।' },
      { title: 'Customer-কে issue করুন', detail: 'Phone number দিয়ে membership card দিন — expire date set করতে পারেন।' },
    ],
    outcomes: [
      'VIP customer auto-discount পাবে',
      'Premium feel — brand loyalty বাড়বে',
    ],
  },
  'marketing:winback': {
    title: '🔄 Win-Back (churn customer)',
    steps: [
      { title: 'AI churn list দেখুন', detail: 'অনেকদিন আসেনি এমন customer auto identify হবে।' },
      { title: 'WhatsApp / SMS message পাঠান', detail: 'Special offer দিয়ে ফেরত আনার চেষ্টা করুন।' },
    ],
    outcomes: [
      'হারিয়ে যাওয়া customer ফেরত আসবে',
      'নতুন customer acquire করার চেয়ে অনেক সস্তা',
    ],
  },
  'marketing:whatsapp': {
    title: '💬 WhatsApp Marketing',
    steps: [
      { title: 'Customer segment বেছে নিন', detail: 'সব customer / VIP / churn — যাকে message পাঠাবেন।' },
      { title: 'Message + offer লিখুন', detail: 'Template বানিয়ে bulk send করুন।' },
    ],
    outcomes: [
      'সরাসরি customer-এর phone-এ পৌঁছাবেন',
      'Email-এর চেয়ে অনেক বেশি open rate',
    ],
  },
  'marketing:reviews': {
    title: '⭐ Reviews কীভাবে handle করবেন?',
    steps: [
      { title: 'Customer order শেষে review দেয়', detail: 'Rating + comment + AI sentiment auto detect হয়।' },
      { title: 'Negative review দ্রুত respond করুন', detail: 'AI alert দেবে — সাথে সাথে action নিতে পারবেন।' },
      { title: 'Positive review-কে Google-এ redirect করুন', detail: '5⭐ দিলে Google review page-এ যাবে।' },
    ],
    outcomes: [
      'Online reputation শক্তিশালী হবে',
      'সমস্যা public হওয়ার আগেই solve করতে পারবেন',
      'Google rating বাড়বে → নতুন customer আসবে',
    ],
  },

  // ===== Insights =====
  'insights:analytics': {
    title: '📊 Analytics কীভাবে পড়বেন?',
    steps: [
      { title: 'Date range select করুন', detail: 'আজ / এই সপ্তাহ / মাস / custom — যেকোনো সময়ের data দেখুন।' },
      { title: 'Top item + peak hour দেখুন', detail: 'কোন item সবচেয়ে বেশি বিক্রি, কোন সময় ভিড় বেশি।' },
    ],
    outcomes: [
      'Menu optimize করার data পাবেন',
      'Staff scheduling smart হবে',
      'বেশি বিক্রির item-এ promotion দিতে পারবেন',
    ],
  },
  'insights:multi-outlet': {
    title: '🏢 Multi-Outlet Comparison',
    steps: [
      { title: 'সব branch একসাথে দেখুন', detail: 'প্রতিটা outlet-এর sale, order count, performance side-by-side।' },
    ],
    outcomes: [
      'কোন branch ভালো / দুর্বল — তাড়াতাড়ি ধরা পড়বে',
      'Best practice এক branch থেকে অন্যটায় apply করতে পারবেন',
    ],
  },
  'insights:hot-zone': {
    title: '🗺️ Hot-Zone Map',
    steps: [
      { title: 'Customer location দেখুন', detail: 'কোন এলাকা থেকে customer বেশি আসছে — map-এ heat zone।' },
    ],
    outcomes: [
      'Delivery / marketing target এলাকা ঠিক করতে পারবেন',
      'নতুন branch কোথায় খুলবেন — data-driven সিদ্ধান্ত',
    ],
  },
};
