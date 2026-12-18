const key = process.env.GEMINI_API_KEY;
const API = 'https://generativelanguage.googleapis.com/v1beta';
const prompt = `Чи LFS Shanghai брэндийн маркетингийн мэргэжилтэн. Шанхайд аялах Монголчуудад зориулсан Facebook/Instagram-д шууд тавихад бэлэн 3 пост бич. Пост 1: Шанхайн өвлийн аялал, Пост 2: метро ашиглах зөвлөгөө, Пост 3: VIP үйлчилгээ. Пост бүр 8-10 догол мөртэй урт caption. Хариу: JSON array ЗӨВХӨН: [{"title":"","format":"single|carousel","caption":"","hashtags":"","imageSearch":""}]`;
async function one(model, label) {
  const gen = { temperature: 0.85, maxOutputTokens: 2500, thinkingConfig: { thinkingBudget: 0 } };
  const t = Date.now();
  try {
    const ctrl = new AbortController(); const tm = setTimeout(()=>ctrl.abort(), 45000);
    const r = await fetch(`${API}/models/${model}:generateContent?key=${key}`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ contents:[{role:'user',parts:[{text:prompt}]}], generationConfig: gen }), signal: ctrl.signal });
    clearTimeout(tm); const d = await r.json();
    const txt = (d.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought&&p.text).map(p=>p.text).join('');
    console.log(`${label} ${model} → ${r.status} ${((Date.now()-t)/1000).toFixed(1)}s len=${txt.length} ${d.candidates?.[0]?.finishReason||''} ${(d.error?.message||'').slice(0,90)}`);
  } catch (e) { console.log(`${label} ${model} → EXC ${((Date.now()-t)/1000).toFixed(1)}s ${e.message}`); }
}
(async () => {
  const models = ['gemini-2.5-flash','gemini-3-flash-preview','gemini-2.5-flash-lite','gemini-flash-lite-latest','gemini-3.8-flash','gemini-3.5-flash'];
  for (let round = 1; round <= 3; round++) {
    await Promise.all(models.map(m => one(m, 'R'+round)));
  }
})();
