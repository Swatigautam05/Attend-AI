export function getStoredUser() {
  try {
    const raw = localStorage.getItem("attendai_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
