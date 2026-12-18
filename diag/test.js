// Түр оношлогоо: LFS webhook-ийн Gemini дуудлага яагаад унадгийг хэмжинэ. Түлхүүрийг хэвлэхгүй.
const { askGemini } = require('./ai');
const key = process.env.GEMINI_API_KEY;
const API = 'https://generativelanguage.googleapis.com/v1beta';
const prompt = `Чи LFS Shanghai брэндийн маркетингийн мэргэжилтэн. Шанхайд аялах Монголчуудад зориулсан Facebook/Instagram-д шууд тавихад бэлэн 3 пост бич. Пост 1: Шанхайн өвлийн аялал, Пост 2: метро ашиглах зөвлөгөө, Пост 3: VIP үйлчилгээ. Пост бүр 8-10 догол мөртэй урт caption. Хариу: JSON array ЗӨВХӨН: [{"title":"","format":"single|carousel","caption":"","hashtags":"","imageSearch":""}]`;
(async () => {
  const r0 = await fetch(`${API}/models?key=${key}`); const d0 = await r0.json();
  const names = (d0.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/','')).filter(n=>/flash/.test(n)&&!/image|tts|live|lite/.test(n));
  console.log('flash models:', names.join(', '));
  for (const model of names.slice(0,8)) {
    for (const think of [true,false]) {
      const gen = { temperature: 0.85, maxOutputTokens: 2500 }; if (think) gen.thinkingConfig = { thinkingBudget: 0 };
      const t = Date.now();
      try {
        const ctrl = new AbortController(); const tm = setTimeout(()=>ctrl.abort(), 60000);
        const r = await fetch(`${API}/models/${model}:generateContent?key=${key}`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ contents:[{role:'user',parts:[{text:prompt}]}], generationConfig: gen }), signal: ctrl.signal });
        clearTimeout(tm); const d = await r.json();
        const txt = (d.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought&&p.text).map(p=>p.text).join('');
        console.log(`${model} thinkingBudget0=${think} → ${r.status} ${((Date.now()-t)/1000).toFixed(1)}s len=${txt.length} finish=${d.candidates?.[0]?.finishReason||''} ${(d.error?.message||'').slice(0,140)}`);
      } catch (e) { console.log(`${model} thinkingBudget0=${think} → EXC ${((Date.now()-t)/1000).toFixed(1)}s ${e.message}`); }
    }
  }
  for (const [b,p] of [[8000,4000],[50000,25000]]) {
    const t = Date.now(); const r = await askGemini({ prompt, max_tokens: 2500, temperature: 0.85, budgetMs: b, perTryMs: p });
    console.log(`askGemini budget=${b} perTry=${p} → ${((Date.now()-t)/1000).toFixed(1)}s`, r.error ? 'ERROR: '+r.error.message : 'OK len='+r.text.length);
  }
})();
