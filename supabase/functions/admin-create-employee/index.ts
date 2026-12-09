import { createClient } from "npm:@supabase/supabase-js@2.89.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return reply({ error: "Server auth configuration is missing." }, 500);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return reply({ error: "Authentication required." }, 401);

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return reply({ error: "Invalid session." }, 401);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: actor, error: actorError } = await admin
    .from("profiles")
    .select("id,role,is_active")
    .eq("id", authData.user.id)
    .single();
  if (actorError || !actor?.is_active || actor.role !== "ADMIN") {
    return reply({ error: "Only an active Admin can create employee accounts." }, 403);
  }

  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return reply({ error: "Invalid JSON body." }, 400);
  }

  const fullName = String(input.full_name || "").trim();
  const email = String(input.email || "").trim().toLowerCase();
  const password = String(input.password || "");
  const employeeCode = String(input.employee_code || "").trim();
  const assignedPicName = String(input.assigned_pic_name || "").trim();
  const division = String(input.division || "").trim().toUpperCase();
  const role = String(input.role || "").trim().toUpperCase();
  const allowedRoles = ["ADMIN", "SALES", "MAINTENANCE", "ENGINEERING", "PLANNER", "MANAGEMENT", "DIRECTOR"];
  const allowedDivisions = ["ADMIN", "SALES", "MAINTENANCE", "ENGINEERING", "PLANNER", "MANAGEMENT"];

  if (!fullName || !email || !password || !employeeCode || !division || !role) {
    return reply({ error: "Nama, email, password awal, Employee ID, role, dan division wajib diisi." }, 400);
  }
  if (password.length < 10) return reply({ error: "Password awal minimal 10 karakter." }, 400);
  if (!allowedRoles.includes(role) || !allowedDivisions.includes(division)) {
    return reply({ error: "Role atau division tidak valid." }, 400);
  }

  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("employee_code", employeeCode)
    .maybeSingle();
  if (existing) return reply({ error: "Employee ID sudah digunakan." }, 409);

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createError || !created.user) {
    return reply({ error: createError?.message || "Account creation failed." }, 400);
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({
      full_name: fullName,
      email,
      employee_code: employeeCode,
      assigned_pic_name: assignedPicName || null,
      role,
      division,
      is_active: true,
    })
    .eq("id", created.user.id);

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return reply({ error: "Profile creation failed: " + profileError.message }, 500);
  }

  return reply({
    user: {
      id: created.user.id,
      email,
      full_name: fullName,
      employee_code: employeeCode,
      role,
      division,
      is_active: true,
    },
  }, 201);
});
