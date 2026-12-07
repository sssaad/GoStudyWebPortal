import axios from "axios";
import { getToken } from "./getToken";
import { portalHeaders } from "./portalHeaders";

function storedAdmin(value) {
  if (!value || typeof value !== "object") return null;
  if (Array.isArray(value)) return storedAdmin(value[0]);
  const id = value.admin_user_id || value.user_id || value.id || value.userid;
  const version = value.session_version ?? value.sessionVersion;
  if (id && version != null && String(version).trim() &&
      (value.roleid == null || Number(value.roleid) === 6)) {
    return { id, version: String(version) };
  }
  return storedAdmin(value.userdata) || storedAdmin(value.data) || storedAdmin(value.user);
}

function readAdminSession() {
  for (const storage of [localStorage, sessionStorage]) {
    const id = storage.getItem("admin_user_id") || storage.getItem("user_id") ||
      storage.getItem("userid") || storage.getItem("teacherid");
    const version = storage.getItem("session_version") || storage.getItem("sessionVersion");
    if (id && version) return { id, version };
    for (let i = 0; i < storage.length; i++) {
      const raw = storage.getItem(storage.key(i));
      if (!raw || !/^[{[]/.test(raw.trimStart())) continue;
      try {
        const admin = storedAdmin(JSON.parse(raw));
        if (admin) return admin;
      } catch { /* Ignore unrelated storage values. */ }
    }
  }
  return null;
}

export async function getTeacherEarnings(signal) {
  const { id, version } = readAdminSession() || {};
  if (!id || !version) throw new Error("Please sign in again to view Teacher Earnings.");
  const token = await getToken();
  if (!token) throw new Error("Could not authenticate the report request.");
  const { data } = await axios.post(
    "https://api.learnyourlanguage.org/RestController_Thirdparty.php?view=portal_teacher_earnings",
    { token, admin_user_id: id, session_version: version },
    { headers: portalHeaders, signal }
  );
  if (Number(data?.statusCode) !== 200 || !Array.isArray(data.data)) {
    throw new Error(data?.message || "Could not load teacher earnings.");
  }
  return data.data;
}
