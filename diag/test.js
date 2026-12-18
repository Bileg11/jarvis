const { askGemini } = require('./ai');
const prompt = `Чи LFS Shanghai брэндийн маркетингийн мэргэжилтэн. Шанхайд аялах Монголчуудад зориулсан Facebook/Instagram-д шууд тавихад бэлэн 3 пост бич. Пост 1: Шанхайн өвлийн аялал, Пост 2: метро ашиглах зөвлөгөө, Пост 3: VIP үйлчилгээ. Пост бүр 8-10 догол мөртэй урт caption. Хариу: JSON array ЗӨВХӨН: [{"title":"","format":"single|carousel","caption":"","hashtags":"","imageSearch":""}]`;
(async () => {
  for (let i = 1; i <= 4; i++) {
    const t = Date.now(); const r = await askGemini({ prompt, max_tokens: 3500, temperature: 0.85, budgetMs: 45000, perTryMs: 22000 });
    let parsed = 'n/a'; if (r.text) { try { parsed = JSON.parse(r.text.match(/\[[\s\S]*\]/)[0]).length + ' posts'; } catch (e) { parsed = 'JSON эвдэрсэн'; } }
    console.log(`RUN${i} ${((Date.now()-t)/1000).toFixed(1)}s`, r.error ? 'ERROR: '+r.error.message : 'OK '+parsed);
  }
  const t = Date.now(); const r = await askGemini({ prompt: 'Шанхайд энэ долоо хоногт болох 3 арга хэмжээ', tools:[{google_search:{}}], budgetMs: 20000, perTryMs: 15000 });
  console.log(`EVENTS ${((Date.now()-t)/1000).toFixed(1)}s`, r.error ? 'ERROR: '+r.error.message : 'OK');
})();
