import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json_({ success: false, message: "Method not allowed" }, 405);

  // Supabase verifies the caller JWT before this function runs (verify_jwt=true).
  const scriptUrl = Deno.env.get("MFI_APPS_SCRIPT_URL");
  const sharedSecret = Deno.env.get("MFI_APPS_SCRIPT_SECRET");
  if (!scriptUrl || !sharedSecret) {
    return json_({ success: false, message: "Leads API belum dikonfigurasi. Hubungi administrator." }, 503);
  }

  try {
    const body = await req.json().catch(() => ({}));
    if (body.action !== "list") return json_({ success: false, message: "Unsupported action" }, 400);

    const upstream = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "list", secret: sharedSecret }),
      redirect: "follow",
    });
    if (!upstream.ok) throw new Error("Google Apps Script returned HTTP " + upstream.status);
    const result = await upstream.json();
    if (!result?.success || !Array.isArray(result.data)) {
      throw new Error(result?.message || "Invalid response from Google Apps Script");
    }
    return json_(result, 200);
  } catch (error) {
    return json_({ success: false, message: error.message || String(error) }, 502);
  }
});

function json_(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
