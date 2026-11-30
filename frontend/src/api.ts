const API = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";
export function token(){ return localStorage.getItem("access_token") || ""; }
export async function api(path:string, options:RequestInit={}) {
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type","application/json");
  if(token()) headers.set("Authorization",`Bearer ${token()}`);
  const response = await fetch(`${API}${path}`,{...options,headers});
  const body = await response.json().catch(()=>({detail:"Unexpected server response"}));
  if(!response.ok) throw new Error(body.detail || "Request failed");
  return body;
}
