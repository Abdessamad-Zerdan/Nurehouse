// Stories, quips and jokes, in Turkish and English. Template-based: offline and free.
(function (global) {
  'use strict';
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const I = () => global.I18N;
  const lang = () => (I() ? I().getLang() : 'tr');
  const TR = () => I().TR;

  const ORIGINS = ['adopted', 'street', 'born', 'appeared', 'gift', 'rescued', 'other'];
  const RELATIONS = ['best friends with', 'rivals with', 'sibling of', 'parent of', 'steals food from', 'grooms', 'is afraid of', 'sleeps next to'];

  // ---------------- story ----------------
  function storyTR(c, all) {
    const n = c.name || 'Bu kedi';
    const T = TR();
    const t = c.traits || {};
    const out = [];
    out.push(pick({
      adopted: [`${n} barınaktan geldi ve bir hafta içinde evin en iyi koltuğunu ele geçirdi.`,
        `${n} barınaktan sahiplenildi; yeni eve bir kez göz attı ve “olur” dedi.`],
      street: [`${n} sokakta bulundu; minicik ama sesi kocamandı. Ses hâlâ aynı.`,
        `${n} hayata sokakta başladı, o yüzden yere düşen her kırıntıya saygı duyar.`],
      born: [`${n} bu evde doğdu ve evin sahibi olduğundan bir an bile şüphe etmedi.`,
        `${n} burada doğdu; evi miras olarak görüyor.`],
      appeared: [`${n} bir gün kapıda belirdi ve kalmaya karar verdi.`,
        `Kimse ${T.acc(n)} davet etmedi. ${n} yine de içeri girdi ve konu kapandı.`],
      gift: [`${n} hediye olarak geldi ve kısa sürede onu alan kişilerin patronu oldu.`],
      rescued: [`${n} zor bir yerden kurtarıldı ve o günden beri rahat köşeler topluyor.`],
      other: [`${T.gen(n)} bu eve nasıl geldiği konusunda kimse anlaşamıyor, ${n} da anlatmıyor.`]
    }[c.origin] || [`${n} burada yaşıyor ve bu, bu evle ilgili en önemli bilgi.`]));
    if (t.energy >= 70) out.push(pick([`Gece 3'te ${n} kimsenin anlamadığı bir sebeple evde tur atar.`, `${T.gen(n)} iki hızı var: uyku ve tam gaz.`]));
    else if (t.energy <= 30) out.push(pick([`${n} on sekiz saatten az uyuduğu günü başarısız sayar.`, `${n} sadece yerdeki güneş lekesi kaydığında hareket eder.`]));
    if (t.social >= 70) out.push(pick([`${n} herkesi odadan odaya takip eder, her duşu denetler.`, `Hiçbir kucak güvende değil: biri oturur oturmaz ${n} oradadır.`]));
    else if (t.social <= 30) out.push(pick([`${n} aileyi dolabın üstünden, güvenli mesafeden izlemeyi sever.`, `Misafirler ${T.acc(n)} nadiren görür; bazıları ${T.gen(n)} bir efsane olduğunu düşünür.`]));
    if (t.foodie >= 70) out.push(pick([`${n} mama paketinin açıldığını üç oda öteden duyar.`, `${n} öğün saatlerini dakikası dakikasına bilir ve her gecikmeyi yüksek sesle bildirir.`]));
    if (t.grumpy >= 70) out.push(pick([`${T.gen(n)} her konuda bir fikri var ve çoğu olumsuz.`, `${n} ev halkına iyi günlerinde katlanır.`]));
    else if (t.grumpy <= 20) out.push(pick([`${n} hayatında kimseye tıslamadı, elektrik süpürgesine bile.`, `${n} öyle tatlı ki komşunun köpeği bile arkadaşı.`]));
    if (c.spot) out.push(`En sevdiği yer: ${c.spot.replace(/\.$/, '')}.`);
    if (c.likes) out.push(`Bayıldığı şeyler: ${c.likes.replace(/\.$/, '')}.`);
    if (c.dislikes) out.push(`Asla affetmedikleri: ${c.dislikes.replace(/\.$/, '')}.`);
    for (const r of c.relations || []) {
      const o = (all || []).find(x => x.id === r.to);
      if (!o) continue;
      const on = o.name || 'diğer kedi';
      const txt = {
        'best friends with': `${n} ile ${on} en yakın arkadaş; genelde aynı yığının içinde bulunurlar.`,
        'rivals with': `${n} ile ${on} rakip; koridor tartışmalı bölge.`,
        'sibling of': `${n} ile ${on} kardeş; aynı kötü fikirler oradan geliyor.`,
        'parent of': `${n}, ${T.gen(on)} ebeveyni ve onu hâlâ odanın öbür ucundan gözler.`,
        'steals food from': `${n}, ${on} başını çevirdiği an onun mamasını çalar.`,
        'grooms': `${n}, ${T.acc(on)} istese de istemese de yalayıp temizler.`,
        'is afraid of': `${n} gizlice ${T.abl(on)} korkar.`,
        'sleeps next to': `${n} her gece ${T.gen(on)} yanında uyur.`
      }[r.type];
      if (txt) out.push(txt);
    }
    out.push(pick([`${n} konuşabilseydi ilk kelimesi “daha” olurdu.`, `Her evin bir ${T.dat(n)} ihtiyacı var; bu ev şanslı, gerçeği burada.`,
      `${T.gen(n)} hayattaki hedefi basit: sıcak olmak, tok olmak, sevilmek.`,
      `Evde kime sorsan aynı şeyi söyler: bu evi ${n} yönetiyor.`]));
    return out.join(' ');
  }

  function storyEN(c, all) {
    const n = c.name || 'This cat';
    const t = c.traits || {};
    const out = [];
    out.push(pick({
      adopted: [`${n} came home from a shelter and took over the best chair within a week.`],
      street: [`${n} was found on the street, small and loud, and has been loud indoors ever since.`],
      born: [`${n} was born right here at home and has never once doubted owning the place.`],
      appeared: [`${n} simply showed up at the door one day and decided to stay.`],
      gift: [`${n} arrived as a gift and quickly became the boss of the people who received it.`],
      rescued: [`${n} was rescued from a tough spot and has been collecting comfortable spots ever since.`],
      other: [`Nobody fully agrees on how ${n} arrived, and ${n} is not telling.`]
    }[c.origin] || [`${n} lives here, and that is the most important fact about this house.`]));
    if (t.energy >= 70) out.push(`At 3 a.m. ${n} runs laps through the house for reasons nobody understands.`);
    else if (t.energy <= 30) out.push(`${n} considers any day with fewer than eighteen hours of sleep a failure.`);
    if (t.social >= 70) out.push(`${n} follows everyone from room to room and supervises every shower.`);
    else if (t.social <= 30) out.push(`${n} prefers to watch the family from the top of the wardrobe.`);
    if (t.foodie >= 70) out.push(`${n} can hear a food packet open from three rooms away.`);
    if (t.grumpy >= 70) out.push(`${n} has opinions about everything, and most of them are negative.`);
    else if (t.grumpy <= 20) out.push(`${n} has never hissed at anyone, not even the vacuum cleaner.`);
    if (c.spot) out.push(`${n}'s favorite place is ${c.spot.replace(/\.$/, '')}.`);
    if (c.likes) out.push(`${n} loves ${c.likes.replace(/\.$/, '')}.`);
    if (c.dislikes) out.push(`${n} cannot stand ${c.dislikes.replace(/\.$/, '')}.`);
    for (const r of c.relations || []) {
      const o = (all || []).find(x => x.id === r.to);
      if (o) out.push(`${n} ${r.type} ${o.name}.`.replace('best friends with', 'is best friends with').replace('rivals with', 'is rivals with').replace('sibling of', 'is the sibling of').replace('parent of', 'is the parent of'));
    }
    out.push(pick([`If ${n} could talk, the first word would be "more".`, `Ask anyone at home: ${n} runs this place.`]));
    return out.join(' ');
  }

  function generate(cat, all) { return lang() === 'en' ? storyEN(cat, all) : storyTR(cat, all); }

  function storyLines(cat) {
    return (cat.story || '').split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(x => x.length > 6 && x.length < 140);
  }

  // ---------------- short quips (click / hover) ----------------
  function quip(cat) {
    const t = cat.traits || {};
    const en = lang() === 'en';
    const pool = en ? ['Mrrp?', 'Meow.', '...', 'Mrrrow!', 'Prrrr.'] : ['Mrrr?', 'Miyav.', '...', 'Miyaaav!', 'Prrrr.'];
    if (t.grumpy >= 60) pool.push(...(en ? ['Hss.', 'No.', 'Leave me alone.', 'Ugh, humans.'] : ['Kss!', 'Hayır.', 'Rahat bırak beni.', 'Of, insanlar…', 'Dokunma, ücretli.']));
    if (t.foodie >= 60) pool.push(...(en ? ['Is it dinner yet?', 'Snack?', 'I smell tuna.'] : ['Mama vakti mi?', 'Atıştırmalık?', 'Ton balığı kokusu alıyorum.', 'Tabağın dibi görünüyor!']));
    if (t.energy <= 35) pool.push(...(en ? ['Five more minutes…', 'Zzz… huh?'] : ['Beş dakika daha…', 'Zzz… ne oldu?', 'Yoruldum, taşı beni.']));
    if (t.energy >= 65) pool.push(...(en ? ['WHEEE!', 'Again! Again!'] : ['Vuhuuu!', 'Bir daha! Bir daha!', 'Hızlı sallaaa!']));
    if (t.social >= 65) pool.push(...(en ? ['Pet me!', 'Hi hi hi!', 'Don\'t go!'] : ['Sev beni!', 'Selam selam selam!', 'Gitme!', 'Kucak lütfen.']));
    if (t.social <= 35) pool.push(...(en ? ['Don\'t look at me.', 'I was never here.'] : ['Bana bakma.', 'Ben hiç burada değildim.']));
    return pick(pool);
  }

  // ---------------- jokes to the owners ----------------
  // ctx: { owner, others: [names], hour, cat }
  function joke(cat, ctx) {
    const en = lang() === 'en';
    const n = cat.name || (en ? 'Cat' : 'Kedi');
    const o = ctx.owner || (en ? 'human' : 'insan');
    const h = ctx.hour;
    const t = cat.traits || {};
    const other = ctx.others && ctx.others.length ? pick(ctx.others) : null;
    const time = `${String(h).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
    if (en) {
      const p = [
        `${o}, you've been staring at that screen for ages. Stare at me instead.`,
        `${o}, I knocked something off the table. You'll find out which one later.`,
        `${o}, your keyboard is warm. Just saying.`,
        `I'm not saying I'm the boss, ${o}. I'm saying you work for my food.`,
        `${o}, did you save your file? I'm about to walk on the keyboard.`,
        `This code has a bug, ${o}. I can see it. I'm a cat, I catch bugs.`,
        `${o}, my bowl is half empty. I'm a pessimist about bowls.`,
        `I meowed at 5 a.m. because I love you, ${o}. Mostly the food part.`
      ];
      if (h >= 23 || h < 5) p.push(`${o}, it's ${time}. I've already had three naps. Go to bed.`);
      if (h >= 6 && h < 10) p.push(`Good morning ${o}! Breakfast first, then your little computer job.`);
      if (other) p.push(`${o}, ${other} ate my food again. I want a lawyer.`, `${other} is on my favorite spot. Do something, ${o}.`);
      if (t.foodie >= 60) p.push(`${o}, I've calculated it: it's been 0 minutes since my last snack and that's too long.`);
      if (t.grumpy >= 60) p.push(`${o}, I've reviewed your work. One star. Too few treats.`);
      return pick(p);
    }
    const T = TR();
    const p = [
      `${o}, saatlerdir o ekrana bakıyorsun. Biraz da bana bak.`,
      `${o}, masadan bir şey düşürdüm. Hangisi olduğunu sonra anlarsın.`,
      `${o}, klavyen sıcacık. Öylesine söylüyorum.`,
      `Patron benim demiyorum ${o}. Sadece benim mamam için çalıştığını söylüyorum.`,
      `${o}, dosyanı kaydettin mi? Klavyenin üstünden yürümek üzereyim.`,
      `Bu kodda hata var ${o}. Görüyorum. Ben kediyim, böcek yakalarım.`,
      `${o}, tabağımın yarısı boş. Tabak konusunda karamsarım.`,
      `Sabah 5'te seni sevdiğim için miyavladım ${o}. Çoğunlukla mama kısmı için.`,
      `${o}, bugün de beni seçtiğin için teşekkürler. Şimdi mama.`,
      `${o}, bu kadar çalışıyorsun, bari bana bir kedi otu al.`,
      `Ben ${n}. ${T.gen(n)} kuralları: 1) Mama. 2) Mama. 3) Sevgi. 4) Yine mama.`,
      `${o}, toplantıdaysan kameraya kuyruğumu göstermemi ister misin?`,
      `${o}, kapıyı açık bırak. Girmeyeceğim, sadece seçeneğim olsun.`,
      `Kutuyu atma ${o}. O kutu benim yeni evim.`,
      `${o}, kahven soğuyor. Ben olsam içerdim. Yalan, devirirdim.`,
      `${o}, ekrandaki o fare benim mi? Neden tıklıyorsun ona?`
    ];
    if (h >= 23 || h < 5) p.push(`${o}, saat ${time} oldu. Ben üçüncü uykuma geçtim. Sen de yat artık.`, `Gece gece ne çalışıyorsun ${o}? Gel yatağı ısıtalım.`);
    if (h >= 6 && h < 10) p.push(`Günaydın ${o}! Önce kahvaltım, sonra senin küçük bilgisayar işin.`);
    if (h >= 12 && h < 14) p.push(`${o}, öğle arası! Senin öğle arası benim mama aram demek.`);
    if (other) p.push(`${o}, ${other} yine mamamı yedi. Avukat istiyorum.`, `${other} en sevdiğim yere oturmuş. Bir şey yap ${o}!`, `${o}, ${T.dat(other)} söyle, benim koltuğum benim koltuğum.`);
    if (t.foodie >= 60) p.push(`${o}, hesapladım: son atıştırmalığımdan beri tam 0 dakika geçti. Bu çok uzun.`, `${o}, buzdolabının sesini duydum. Bana bir şey mi çıkardın?`);
    if (t.grumpy >= 60) p.push(`${o}, çalışmanı inceledim. Bir yıldız. Ödül maması az.`, `Seni seviyorum ${o}. Ama bunu kimseye söylersen inkâr ederim.`);
    if (t.energy <= 35) p.push(`${o}, ben uyuyorum, sen çalışıyorsun. Bence adil bir iş bölümü.`);
    if (t.social >= 65) p.push(`${o}, beni severken çalışabilirsin. Tek elle yazmayı öğren.`);
    return pick(p);
  }

  // A greeting with the owner's name (used when a cat lands, wakes up or the app starts).
  function greet(cat, owner) {
    const en = lang() === 'en';
    if (!owner) return quip(cat);
    return pick(en ? [`Hi ${owner}!`, `${owner}! There you are.`, `Meow, ${owner}!`]
      : [`Selam ${owner}!`, `${owner}! Buradasın demek.`, `Miyav ${owner}!`, `${owner}, özledim seni.`]);
  }

  global.Stories = { generate, storyLines, quip, joke, greet, ORIGINS, RELATIONS };
})(typeof window !== 'undefined' ? window : globalThis);
