// Pure rule-based review sentiment — no AI, no API key, no cost.
// Classifies via rating + Bangla/English/Banglish keyword matching.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface Body {
  review_id: string;
}

const POSITIVE_KEYWORDS = [
  // English
  "good", "great", "excellent", "amazing", "awesome", "love", "loved", "best", "delicious",
  "tasty", "fresh", "perfect", "wonderful", "fantastic", "nice", "yummy", "happy", "recommend",
  // Banglish
  "valo", "vlo", "bhalo", "vala", "moja", "mojaa", "osadharon", "darun", "darun lagse",
  "shundor", "sundor", "valolaglo", "vallage", "bhallage", "khub valo", "ek number",
  // Bangla
  "ভাল", "ভালো", "চমৎকার", "মজা", "দারুণ", "সুন্দর", "অসাধারণ", "প্রিয়", "এক নম্বর", "খুশি",
];

const NEGATIVE_KEYWORDS = [
  // English
  "bad", "worst", "terrible", "awful", "horrible", "boring", "salty", "cold", "stale",
  "rude", "slow", "expensive", "disappointed", "disgusting", "dirty", "rotten", "burnt",
  "overcooked", "undercooked", "hate", "never", "waste",
  // Banglish
  "kharap", "khrap", "joghonno", "joghonno lagse", "baje", "bazze", "thanda", "noshto",
  "bhul", "bhalo na", "vallaglo na", "khub kharap", "khub baje", "biswadh",
  // Bangla
  "খারাপ", "জঘন্য", "বাজে", "ঠান্ডা", "নষ্ট", "বিস্বাদ", "অতি", "ভুল", "অভিযোগ",
];

function classifyByKeywords(comment: string): "positive" | "negative" | "neutral" | null {
  const lower = comment.toLowerCase();
  let pos = 0;
  let neg = 0;
  for (const kw of POSITIVE_KEYWORDS) if (lower.includes(kw.toLowerCase())) pos++;
  for (const kw of NEGATIVE_KEYWORDS) if (lower.includes(kw.toLowerCase())) neg++;
  if (pos === 0 && neg === 0) return null;
  if (pos > neg) return "positive";
  if (neg > pos) return "negative";
  return "neutral";
}

function buildSummary(rating: number, sentiment: string, hasComment: boolean): string {
  const ratingBn = ["০", "১", "২", "৩", "৪", "৫"][rating] || String(rating);
  if (sentiment === "positive") {
    return `${ratingBn}★ — খুশি গ্রাহক${hasComment ? ", ভালো ফিডব্যাক" : ""}।`;
  }
  if (sentiment === "negative") {
    return `${ratingBn}★ — অসন্তুষ্ট${hasComment ? ", অভিযোগ আছে" : ""}, যোগাযোগ করুন।`;
  }
  return `${ratingBn}★ — সাধারণ অভিজ্ঞতা${hasComment ? ", মিশ্র মতামত" : ""}।`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { review_id } = (await req.json()) as Body;
    if (!review_id) {
      return new Response(JSON.stringify({ error: "missing_review_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: review, error: revErr } = await supabase
      .from("customer_reviews")
      .select("id, rating, comment, restaurant_id, order_id, restaurants(name, alert_email, owner_id)")
      .eq("id", review_id)
      .maybeSingle();
    if (revErr || !review) throw revErr || new Error("review_not_found");

    // Rating-based baseline
    let sentiment: "positive" | "negative" | "neutral" = "neutral";
    if (review.rating >= 4) sentiment = "positive";
    else if (review.rating <= 2) sentiment = "negative";

    // Refine with keyword analysis if comment exists
    const hasComment = !!(review.comment && review.comment.trim().length > 2);
    if (hasComment) {
      const kwSentiment = classifyByKeywords(review.comment!);
      if (kwSentiment) {
        // If keyword strongly contradicts rating, mark neutral; else trust keywords for 3★
        if (review.rating === 3) {
          sentiment = kwSentiment;
        } else if (
          (sentiment === "positive" && kwSentiment === "negative") ||
          (sentiment === "negative" && kwSentiment === "positive")
        ) {
          sentiment = "neutral";
        }
      }
    }

    const aiSummary = buildSummary(review.rating, sentiment, hasComment);

    await supabase
      .from("customer_reviews")
      .update({
        sentiment,
        ai_summary: aiSummary,
        owner_notified: sentiment === "negative" || review.rating <= 2,
      })
      .eq("id", review_id);

    // Email alert on negative — unchanged
    const restaurant = review.restaurants as
      | { name: string; alert_email: string | null; owner_id: string }
      | null;
    let alertSent = false;
    if ((sentiment === "negative" || review.rating <= 2) && restaurant?.alert_email) {
      const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
      if (RESEND_API_KEY) {
        try {
          const emailResp = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${RESEND_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: "Flavor Alerts <onboarding@resend.dev>",
              to: [restaurant.alert_email],
              subject: `⚠️ ${review.rating}★ rating at ${restaurant.name}`,
              html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:20px;background:#fff5f5;border-radius:12px;border:2px solid #fecaca">
                <h2 style="color:#dc2626;margin:0 0 8px">⚠️ Low rating alert</h2>
                <p style="color:#1f2937;margin:0 0 12px">${restaurant.name} এ একজন কাস্টমার <b>${review.rating}★</b> rating দিয়েছেন।</p>
                ${review.comment ? `<blockquote style="background:#fff;padding:12px;border-left:3px solid #dc2626;margin:12px 0;color:#374151">"${review.comment}"</blockquote>` : ""}
                <p style="color:#6b7280;font-size:13px"><b>Summary:</b> ${aiSummary}</p>
                <p style="color:#6b7280;font-size:13px;margin-top:16px">কাস্টমার এর সাথে যোগাযোগ করে সমস্যা সমাধান করুন। — Flavor</p>
              </div>`,
            }),
          });
          alertSent = emailResp.ok;
          if (!emailResp.ok) console.warn("Resend failed", await emailResp.text());
        } catch (e) {
          console.warn("Email send error", e);
        }
      }
    }

    return new Response(
      JSON.stringify({ success: true, sentiment, ai_summary: aiSummary, alert_sent: alertSent }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("analyze-review-sentiment error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
