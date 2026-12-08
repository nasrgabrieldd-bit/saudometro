/* Contagem anônima de visitas ao site (Central do dono). Um número aleatório fica guardado no aparelho,
   sem ligação com nome, e-mail ou conta. No máximo uma vez por dia. */
(function () {
  try {
    var URL = "https://dqnkgzumwwildwrlioer.supabase.co/rest/v1/rpc/track_device";
    var KEY = "sb_publishable_vqTLMORo1lr0Rs8fZb1gNw_B60LAlpL";
    if (navigator.doNotTrack === "1" || /bot|crawl|spider|lighthouse/i.test(navigator.userAgent)) return;
    var ls = localStorage, id = ls.getItem("saudometro-device");
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      id = (crypto.randomUUID && crypto.randomUUID()) || "";
      if (!/^[0-9a-f-]{36}$/i.test(id)) return;
      ls.setItem("saudometro-device", id);
    }
    var d = new Date(), k = d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate() + ":site";
    if (ls.getItem("saudometro-device-sent") === k) return;
    ls.setItem("saudometro-device-sent", k);
    fetch(URL, {
      method: "POST", keepalive: true,
      headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_device: id, p_kind: "site" })
    }).catch(function () {});
  } catch (e) { /* sem storage ou rede: só não conta */ }
})();
