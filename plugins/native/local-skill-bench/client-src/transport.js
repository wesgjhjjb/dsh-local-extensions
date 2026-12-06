export async function api(body, signal) {
  const response = await fetch("/api/skill-bench", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(body),
    signal,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {}
  if (!data || !data.ok) {
    throw new Error(data?.error?.message || "HTTP " + response.status);
  }
  return data.value;
}

export function sessionKey() {
  try {
    let value = localStorage.getItem("skill-bench-session");
    if (!value) {
      value = "web-" + Math.random().toString(36).slice(2, 10);
      localStorage.setItem("skill-bench-session", value);
    }
    return value;
  } catch {
    return "web";
  }
}

export function formatValue(value) {
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}
