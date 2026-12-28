import axios from "axios";

const secret = () => (process.env.INTERNAL_SECRET || "uniz-core").trim();

/** Push only. Returns false instead of failing the action that triggered it. */
export async function sendPush(payload: Record<string, unknown>): Promise<boolean> {
  const base = process.env.NOTIFY_URL || "http://uniz-gateway-api:3000/api/v1";
  try {
    await axios.post(`${base}/notifications/push/send`, payload, {
      headers: { "x-internal-secret": secret() },
      timeout: 5000,
    });
    return true;
  } catch (e: any) {
    console.warn("[Academics] Notification failed:", e?.message);
    return false;
  }
}

export function userServiceUrl(): string {
  const gateway = process.env.GATEWAY_URL || "http://localhost:3000/api/v1";
  return (process.env.USER_SERVICE_URL || `${gateway}/profile`)
    .replace(/\/health$/, "")
    .replace(/\/$/, "");
}

/** Put an entry on the public notice board. */
export async function postNotice(title: string, content: string, link?: string): Promise<boolean> {
  try {
    await axios.post(
      `${userServiceUrl()}/internal/notices`,
      { title, content, link },
      { headers: { "x-internal-secret": secret() }, timeout: 5000 },
    );
    return true;
  } catch (e: any) {
    console.warn("[Academics] Notice failed:", e?.message);
    return false;
  }
}

/** The department on the staff profile, or "" when it cannot be read. */
export async function staffDepartment(username: string): Promise<string> {
  try {
    const res = await axios.get(
      `${userServiceUrl()}/internal/staff/${encodeURIComponent(username)}`,
      { headers: { "x-internal-secret": secret() }, timeout: 3000 },
    );
    return String(res.data?.department || "").trim();
  } catch (e: any) {
    console.warn("[Academics] Staff department lookup failed:", e?.message);
    return "";
  }
}
