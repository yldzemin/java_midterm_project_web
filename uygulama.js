// WEB SÜRÜMÜNÜN CONTROLLER'I
// Model ve servis sınıfları (Urun, Sepet, SiparisYonetimi...) JavaScript ile YENİDEN YAZILMADI.
// Derlenmiş Java sınıfları eticaret.jar içindedir; CheerpJ onları tarayıcıda çalıştırır.
// Bu dosya sadece ekranı yönetir: butona basılınca Java metodunu çağırır, sonucu ekrana yazar.
// Yani MVC'deki Model aynı kaldı, View (.fxml → index.html) ve Controller (→ bu dosya) değişti.
//
// "await": Java metodunun cevabını bekle demektir. Tarayıcıda her Java çağrısının başına yazılır.

// ==================== ORTAK DEĞİŞKENLER ====================

let java;               // .jar içindeki sınıflara erişim: java.eticaret.model.Urun gibi
let sistem;             // EticaretSistemi nesnesi (JavaFX'teki Main.sistem)
let kullaniciYonetimi, urunYonetimi, siparisYonetimi;
let aktifKullanici;     // giriş yapan kullanıcı (JavaFX'teki Oturum)
let gosterilenUrunler;  // müşteri ekranında listelenen ArrayList<Urun>
let seciliUrun = null;  // satıcının düzenlediği ürün; null ise form "yeni ürün" içindir

const VERI_KLASORU = "/files/veriler";   // tarayıcının kalıcı depolama alanında bir klasör
const EN_BUYUK_INT = 2147483647;         // Java'daki Integer.MAX_VALUE

// ==================== YARDIMCILAR ====================

function bul(id) {
  return document.getElementById(id);
}

// Yeni HTML elemanı oluşturur. textContent kullanıldığı için kullanıcının yazdığı metin
// hiçbir zaman HTML kodu olarak çalışmaz.
function eleman(etiket, metin, sinif) {
  const e = document.createElement(etiket);
  if (metin !== undefined) e.textContent = metin;
  if (sinif) e.className = sinif;
  return e;
}

function tl(sayi) {
  return sayi.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " TL";
}

// Java ArrayList'ini JavaScript dizisine çevirir.
async function listeyeCevir(arrayList) {
  const dizi = [];
  const adet = await arrayList.size();
  for (let i = 0; i < adet; i++) {
    dizi.push(await arrayList.get(i));
  }
  return dizi;
}

// Verilen ekranı gösterir, diğerlerini gizler (EkranYonetici.ekranAc'ın karşılığı).
function ekranAc(id) {
  for (const ekran of document.querySelectorAll(".ekran")) {
    ekran.hidden = ekran.id !== id;
  }
  window.scrollTo(0, 0);
}

// ---- Mesaj kutuları (Alert'in karşılığı). Kullanıcı kapatana kadar beklenir. ----

function mesajGoster(baslik, mesaj, iptalVar) {
  const kutu = bul("mesajKutusu");
  bul("mesajBasligi").textContent = baslik;
  bul("mesajMetni").textContent = mesaj;
  bul("mesajIptal").hidden = !iptalVar;
  kutu.className = baslik === "Hata" ? "hata" : "";
  kutu.returnValue = "iptal";
  kutu.showModal();
  bul("mesajTamam").focus();
  return new Promise(function (bitti) {
    kutu.addEventListener("close", function () {
      bitti(kutu.returnValue === "tamam");
    }, { once: true });
  });
}

function hataGoster(mesaj) { return mesajGoster("Hata", mesaj, false); }
function bilgiGoster(mesaj) { return mesajGoster("Bilgi", mesaj, false); }
function onayIste(soru) { return mesajGoster("Onay", soru, true); }

// Java istisnasının getMessage() metni; JavaScript hatasıysa onun mesajı.
async function hataMetni(e) {
  let mesaj = null;
  if (e && typeof e.getMessage === "function") {
    mesaj = await e.getMessage();
  } else if (e instanceof Error) {
    mesaj = e.message;
  }
  return mesaj || "Beklenmeyen bir hata oluştu.";
}

// ---- Olay dinleyicileri ----

// Aynı anda iki işlem çalışmasın: biri bitmeden gelen tıklamalar yok sayılır.
let mesgul = false;

async function calistir(islem) {
  if (mesgul) return;
  mesgul = true;
  document.body.classList.add("mesgul");
  try {
    await islem();
  } catch (e) {
    // StokYetersizException, YetersizBakiyeException, GecersizGirisException,
    // IllegalArgumentException... hepsi Java'dan buraya gelir.
    console.error(e);
    await hataGoster(await hataMetni(e));
  } finally {
    mesgul = false;
    document.body.classList.remove("mesgul");
  }
}

function tiklaninca(id, islem) {
  bul(id).addEventListener("click", function () { calistir(islem); });
}

function gonderilince(formId, islem) {
  bul(formId).addEventListener("submit", function (olay) {
    olay.preventDefault();   // sayfa yeniden yüklenmesin
    calistir(islem);
  });
}

// ---- Girdi kontrolleri (GirdiKontrol.java'nın karşılığı) ----

function metinAl(id, alanAdi) {
  const metin = bul(id).value.trim();
  if (metin === "") throw new Error("'" + alanAdi + "' boş bırakılamaz!");
  if (metin.includes(";")) throw new Error("'" + alanAdi + "' içinde ';' karakteri kullanılamaz!");
  return metin;
}

function ondalikSayiAl(id, alanAdi, varsayilan) {
  if (varsayilan !== undefined && bul(id).value.trim() === "") return varsayilan;
  const metin = metinAl(id, alanAdi).replace(",", ".");
  const sayi = Number(metin);
  if (!/^-?\d+(\.\d+)?$/.test(metin) || !Number.isFinite(sayi)) {
    throw new Error("'" + alanAdi + "' bir sayı olmalı! Girilen: " + metin);
  }
  return sayi;
}

function tamSayiCevir(metin, alanAdi) {
  if (!/^-?\d+$/.test(metin) || Math.abs(Number(metin)) > EN_BUYUK_INT) {
    throw new Error("'" + alanAdi + "' bir tam sayı olmalı! Girilen: " + metin);
  }
  return Number(metin);
}

function tamSayiAl(id, alanAdi) {
  return tamSayiCevir(metinAl(id, alanAdi), alanAdi);
}

// ---- Tablo ----

// sutunlar: başlıklar; "#" ile başlayan sütun sayıdır, sağa yaslanır.
// satirlar: her biri hücrelerden oluşan dizi. Hücre metin veya HTML elemanı (buton) olabilir.
function tabloyuDoldur(id, sutunlar, satirlar, bosMesaji) {
  const tablo = bul(id);
  tablo.replaceChildren();
  const baslik = tablo.createTHead().insertRow();
  for (const s of sutunlar) {
    baslik.append(eleman("th", s.replace("#", ""), s.startsWith("#") ? "sayi" : ""));
  }
  const govde = tablo.createTBody();
  for (const satir of satirlar) {
    const tr = govde.insertRow();
    for (let i = 0; i < satir.length; i++) {
      const td = eleman("td", undefined, sutunlar[i].startsWith("#") ? "sayi" : "");
      td.append(satir[i]);
      tr.append(td);
    }
  }
  if (satirlar.length === 0) {
    const td = eleman("td", bosMesaji, "bos");
    td.colSpan = sutunlar.length;
    govde.insertRow().append(td);
  }
}

function buton(metin, islem, sinif) {
  const b = eleman("button", metin, sinif);
  b.type = "button";
  b.addEventListener("click", function () { calistir(islem); });
  return b;
}

function butonlar(...liste) {
  const kutu = eleman("div", undefined, "satir");
  kutu.append(...liste);
  return kutu;
}

// ==================== GİRİŞ (GirisController) ====================

async function girisYap() {
  const email = metinAl("girisEmail", "Email");
  const sifre = metinAl("girisSifre", "Şifre");
  aktifKullanici = await kullaniciYonetimi.girisYap(email, sifre);
  bul("girisFormu").reset();

  // rolGetir() her alt sınıfta farklı sonuç döndürür (polymorphism).
  const rol = await aktifKullanici.rolGetir();
  if (rol === "MUSTERI") {
    await musteriEkraniniAc();
  } else if (rol === "SATICI") {
    await saticiEkraniniAc();
  } else {
    await adminEkraniniAc();
  }
}

async function cikisYap() {
  if (await aktifKullanici.rolGetir() === "MUSTERI") {
    const sepet = await aktifKullanici.getSepet();
    await sepet.bosalt();
  }
  aktifKullanici = null;
  ekranAc("giris");
}

// ==================== KAYIT (KayitController) ====================

function rolDegisti() {
  bul("magazaKutusu").hidden = !bul("saticiSecenegi").checked;
}

async function kayitOl() {
  const ad = metinAl("kayitAd", "Ad Soyad");
  const email = metinAl("kayitEmail", "Email");
  const sifre = metinAl("kayitSifre", "Şifre");
  let mesaj;
  if (bul("saticiSecenegi").checked) {
    await kullaniciYonetimi.saticiKayitOl(ad, email, sifre, metinAl("kayitMagaza", "Mağaza adı"));
    mesaj = "Başvurunuz alındı. Admin onayladıktan sonra giriş yapabilirsiniz.";
  } else {
    await kullaniciYonetimi.musteriKayitOl(ad, email, sifre);
    mesaj = "Kayıt başarılı! Şimdi giriş yapabilirsiniz.";
  }
  await sistem.verileriKaydet();
  bul("kayitFormu").reset();
  rolDegisti();
  await bilgiGoster(mesaj);
  ekranAc("giris");
}

// ==================== MÜŞTERİ ANA EKRANI (MusteriAnaController) ====================

async function musteriEkraniniAc() {
  bul("hosgeldinEtiketi").textContent = "Hoş geldiniz, " + await aktifKullanici.getAd();
  await bakiyeyiGuncelle();
  await tumunuGoster();
  ekranAc("musteriAna");
}

async function bakiyeyiGuncelle() {
  bul("bakiyeEtiketi").textContent = "Bakiye: " + tl(await aktifKullanici.getBakiye());
}

async function bakiyeYukle() {
  await aktifKullanici.bakiyeYukle(ondalikSayiAl("bakiyeAlani", "Tutar"));
  await sistem.verileriKaydet();
  await bakiyeyiGuncelle();
  bul("bakiyeAlani").value = "";
}

async function kartlariDoldur(urunler) {
  gosterilenUrunler = urunler;
  const kartlar = [];
  for (const urun of await listeyeCevir(urunler)) {
    kartlar.push(await urunKarti(urun));
  }
  bul("urunKartlari").replaceChildren(...kartlar);
  bul("durumEtiketi").textContent = kartlar.length + " ürün listeleniyor";
}

async function urunKarti(urun) {
  const ad = await urun.getAd();
  const kart = eleman("article", undefined, "kart");
  const adet = eleman("input");
  adet.value = "1";
  adet.inputMode = "numeric";
  adet.setAttribute("aria-label", ad + " adedi");

  kart.append(
    eleman("span", await urun.getKategori() + " · " + await urun.getMagazaAdi(), "soluk"),
    eleman("h3", ad),
    eleman("span", tl(await urun.getFiyat()), "fiyat"),
    // getKargoUcreti() → kargoUcretiHesapla(): her ürün türü farklı hesaplar (polymorphism)
    eleman("span", "Kargo: " + tl(await urun.getKargoUcreti()) + " · Stok: " + await urun.getStok(), "soluk"),
    butonlar(
      adet,
      buton("Sepete Ekle", function () { return sepeteEkle(urun, adet.value.trim()); }, "ana"),
      buton("Detay", async function () { await bilgiGoster(await urun.toString()); })
    )
  );
  return kart;
}

async function tumunuGoster() {
  for (const id of ["kelimeFormu", "kategoriFormu", "aralikFormu"]) bul(id).reset();
  await kartlariDoldur(await urunYonetimi.satistakiUrunler());
}

// --- Method overloading: üçü de urunAra, parametrelere göre Java doğru olanı seçer ---

async function kelimeIleAra() {
  if (bul("aramaAlani").value.trim() === "") return tumunuGoster();
  await kartlariDoldur(await urunYonetimi.urunAra(metinAl("aramaAlani", "Arama")));
}

async function kategoriIleAra() {
  const kategori = bul("kategoriKutusu").value;
  if (kategori === "") throw new Error("Lütfen bir kategori seçin!");
  const max = ondalikSayiAl("kategoriMaxAlani", "En fazla", Number.MAX_VALUE);
  await kartlariDoldur(await urunYonetimi.urunAra(kategori, max));
}

async function fiyatAraligiIleAra() {
  const min = ondalikSayiAl("minFiyatAlani", "En az", 0);
  const max = ondalikSayiAl("maxFiyatAlani", "En fazla", Number.MAX_VALUE);
  if (min > max) throw new Error("En az fiyat, en fazla fiyattan büyük olamaz!");
  await kartlariDoldur(await urunYonetimi.urunAra(min, max));
}

// Java'daki Collections.sort, Urun.compareTo() ile sıralar.
async function sirala(artan) {
  await urunYonetimi.fiyataGoreSirala(gosterilenUrunler, artan);
  await kartlariDoldur(gosterilenUrunler);
}

async function sepeteEkle(urun, adetMetni) {
  const adet = tamSayiCevir(adetMetni, "Adet");
  const sepet = await aktifKullanici.getSepet();
  await sepet.sepeteEkle(urun, adet);
  bul("durumEtiketi").textContent = adet + " x " + await urun.getAd() + " sepete eklendi.";
}

// ==================== SEPET (SepetController) ====================

async function sepetiGoster() {
  const sepet = await aktifKullanici.getSepet();
  const satirlar = [];
  for (const kalem of await listeyeCevir(await sepet.getKalemler())) {
    satirlar.push([
      await kalem.getUrunAdi(),
      await kalem.getMagazaAdi(),
      tl(await kalem.getBirimFiyat()),
      String(await kalem.getAdet()),
      tl(await kalem.getKargo()),
      tl(await kalem.toplamTutar()),
      butonlar(buton("Çıkar", async function () {
        await sepet.sepettenCikar(await kalem.getUrun());
        await sepetiGoster();
      }))
    ]);
  }
  tabloyuDoldur("sepetTablosu", ["Ürün", "Mağaza", "#Birim Fiyat", "#Adet", "#Kargo", "#Toplam", ""],
    satirlar, "Sepetiniz boş.");
  bul("urunToplamEtiketi").textContent = "Ürünler: " + tl(await sepet.urunToplami());
  bul("kargoToplamEtiketi").textContent = "Kargo: " + tl(await sepet.kargoToplami());
  bul("genelToplamEtiketi").textContent = "Toplam: " + tl(await sepet.genelToplam());
  bul("sepetBakiye").textContent = "Bakiye: " + tl(await aktifKullanici.getBakiye());
  ekranAc("sepet");
}

// Tek ödeme yapılır; Java tarafı siparişi satıcılara göre alt siparişlere böler.
async function siparisVer() {
  const siparis = await siparisYonetimi.siparisVer(aktifKullanici);
  await sistem.verileriKaydet();
  await sepetiGoster();
  await bilgiGoster("Siparişiniz alındı!\n\n"
    + "Sipariş No: " + await siparis.getId()
    + "\nKargo takip no: " + await siparis.getKargoTakipNo()
    + "\nMağazalar: " + await siparis.getMagazalarMetni()
    + "\nÖdenen: " + tl(await siparis.toplamTutar()));
}

// ==================== SİPARİŞLERİM (SiparislerimController) ====================

async function siparisleriGoster() {
  const satirlar = [];
  for (const s of await listeyeCevir(await aktifKullanici.getSiparisler())) {
    satirlar.push([
      "#" + await s.getId(),
      await s.getTarihMetni(),
      await s.getMagazalarMetni(),
      await s.getKargoTakipNo(),
      tl(await s.toplamTutar()),
      butonlar(buton("Detay", async function () { await bilgiGoster(await s.toString()); }))
    ]);
  }
  tabloyuDoldur("siparisTablosu", ["No", "Tarih", "Mağazalar", "Kargo Takip", "#Tutar", ""],
    satirlar, "Henüz siparişiniz yok.");
  ekranAc("siparislerim");
}

// ==================== SATICI PANELİ (SaticiPanelController) ====================

async function saticiEkraniniAc() {
  bul("saticiBaslik").textContent = await aktifKullanici.getMagazaAdi() + " – Satıcı Paneli";
  formuTemizle();
  await saticiUrunleriniGoster();

  const satirlar = [];
  for (const alt of await listeyeCevir(await aktifKullanici.getGelenSiparisler())) {
    satirlar.push([
      "#" + await alt.getSiparisNo(),
      await alt.getTarihMetni(),
      await alt.getMusteriAdi(),
      await alt.getUrunlerMetni(),
      tl(await alt.toplamTutar()),
      tl(await alt.komisyonTutari()),
      tl(await alt.saticiKazanci())
    ]);
  }
  tabloyuDoldur("gelenSiparisTablosu",
    ["No", "Tarih", "Müşteri", "Ürünler", "#Tutar", "#Komisyon", "#Kazancınız"], satirlar, "Henüz sipariş gelmedi.");
  bul("saticiRaporu").textContent = await aktifKullanici.raporOlustur();
  ekranAc("saticiPanel");
}

async function saticiUrunleriniGoster() {
  const satirlar = [];
  for (const urun of await listeyeCevir(await aktifKullanici.getUrunler())) {
    satirlar.push([
      await urun.getAd(),
      await urun.getKategori(),
      tl(await urun.getFiyat()),
      String(await urun.getStok()),
      tl(await urun.getKargoUcreti()),
      butonlar(
        buton("Düzenle", function () { return formuDoldur(urun); }),
        buton("Sil", function () { return urunSil(urun); })
      )
    ]);
  }
  tabloyuDoldur("saticiUrunTablosu", ["Ürün", "Kategori", "#Fiyat", "#Stok", "#Kargo", ""],
    satirlar, "Henüz ürününüz yok. Yandaki formdan ekleyebilirsiniz.");
}

function kategoriDegisti() {
  const etiketler = { Elektronik: "Garanti süresi (ay)", Giyim: "Beden (S, M, L...)", Kitap: "Yazar" };
  bul("ozelAlanEtiketi").textContent = etiketler[bul("urunKategori").value] || "Özel bilgi";
}

function formuTemizle() {
  seciliUrun = null;
  bul("urunFormu").reset();
  bul("indirimFormu").reset();
  bul("indirimFormu").hidden = true;
  bul("urunKategori").disabled = false;
  bul("formBasligi").textContent = "Yeni ürün";
  bul("urunKaydet").textContent = "Yeni Ekle";
  kategoriDegisti();
}

async function formuDoldur(urun) {
  const kategori = await urun.getKategori();
  seciliUrun = urun;
  bul("urunKategori").value = kategori;
  bul("urunKategori").disabled = true;   // var olan ürünün kategorisi değiştirilemez
  kategoriDegisti();
  bul("urunAd").value = await urun.getAd();
  bul("urunFiyat").value = await urun.getFiyat();
  bul("urunStok").value = await urun.getStok();
  // Özel alan her alt sınıfta farklıdır.
  if (kategori === "Elektronik") {
    bul("ozelAlan").value = await urun.getGarantiSuresiAy();
  } else if (kategori === "Giyim") {
    bul("ozelAlan").value = await urun.getBeden();
  } else {
    bul("ozelAlan").value = await urun.getYazar();
  }
  bul("formBasligi").textContent = "Ürünü düzenle";
  bul("urunKaydet").textContent = "Güncelle";
  bul("indirimFormu").hidden = false;
  bul("urunAd").focus();
}

async function urunKaydet() {
  const kategori = bul("urunKategori").value;
  if (kategori === "") throw new Error("Lütfen bir kategori seçin!");
  const ad = metinAl("urunAd", "Ürün adı");
  const fiyat = ondalikSayiAl("urunFiyat", "Fiyat");
  const stok = tamSayiAl("urunStok", "Stok");
  const ozel = kategori === "Elektronik" ? tamSayiAl("ozelAlan", "Garanti süresi")
    : metinAl("ozelAlan", kategori === "Giyim" ? "Beden" : "Yazar");

  let mesaj;
  if (seciliUrun === null) {
    const yeni = await urunOlustur(kategori, ad, fiyat, stok, ozel);
    await urunYonetimi.urunEkle(yeni);
    mesaj = "Ürün eklendi:\n" + await yeni.toString();
  } else {
    await urunYonetimi.urunGuncelle(seciliUrun, ad, fiyat, stok);
    if (kategori === "Elektronik") {
      await seciliUrun.setGarantiSuresiAy(ozel);
    } else if (kategori === "Giyim") {
      await seciliUrun.setBeden(ozel);
    } else {
      await seciliUrun.setYazar(ozel);
    }
    mesaj = "Ürün güncellendi.";
  }
  await sistem.verileriKaydet();
  formuTemizle();
  await saticiUrunleriniGoster();
  await bilgiGoster(mesaj);
}

// Kategoriye göre doğru alt sınıfın constructor'ı çağrılır.
async function urunOlustur(kategori, ad, fiyat, stok, ozel) {
  const siniflar = { Elektronik: "ElektronikUrun", Giyim: "GiyimUrunu", Kitap: "KitapUrunu" };
  const Sinif = await java.eticaret.model[siniflar[kategori]];
  return await new Sinif(ad, fiyat, stok, aktifKullanici, ozel);
}

async function urunSil(urun) {
  if (!await onayIste("'" + await urun.getAd() + "' silinsin mi?")) return;
  await urunYonetimi.urunSil(urun);
  await sistem.verileriKaydet();
  formuTemizle();
  await saticiUrunleriniGoster();
}

// KitapUrunu, Indirimli arayüzünü uygulamaz; bu yüzden kitaplara indirim yapılamaz.
async function indirimUygula() {
  const kategori = await seciliUrun.getKategori();
  if (kategori === "Kitap") throw new Error("'Kitap' kategorisindeki ürünlere indirim uygulanamaz.");
  const yuzde = ondalikSayiAl("indirimAlani", "İndirim oranı");
  await seciliUrun.indirimUygula(yuzde / 100);   // her sınıf kendi sınırını uygular
  await sistem.verileriKaydet();
  bul("indirimAlani").value = "";
  await saticiUrunleriniGoster();
  await formuDoldur(seciliUrun);
  await bilgiGoster("İndirim uygulandı. Yeni fiyat: " + tl(await seciliUrun.getFiyat()));
}

// ==================== ADMİN PANELİ (AdminPanelController) ====================

async function adminEkraniniAc() {
  await saticilariGoster();

  // Aynı listede Musteri, Satici ve Admin nesneleri birlikte durur (polymorphism).
  const kullanicilar = [];
  for (const k of await listeyeCevir(await kullaniciYonetimi.tumKullanicilar())) {
    kullanicilar.push([
      String(await k.getId()),
      await k.getRol(),
      await k.getAd(),
      await k.getEmail(),
      butonlar(buton("Detay", function () { return kullaniciDetayi(k); }))
    ]);
  }
  tabloyuDoldur("kullaniciTablosu", ["ID", "Rol", "Ad", "Email", ""], kullanicilar, "Kullanıcı yok.");

  const siparisler = [];
  for (const s of await listeyeCevir(await siparisYonetimi.tumSiparisler())) {
    siparisler.push([
      "#" + await s.getId(),
      await s.getTarihMetni(),
      await s.getMusteriAdi(),
      await s.getMagazalarMetni(),
      tl(await s.toplamTutar()),
      tl(await s.toplamKomisyon())
    ]);
  }
  tabloyuDoldur("tumSiparisTablosu", ["No", "Tarih", "Müşteri", "Mağazalar", "#Tutar", "#Komisyon"],
    siparisler, "Henüz sipariş yok.");
  ekranAc("adminPanel");
}

async function saticilariGoster() {
  const satirlar = [];
  // raporOlustur(): hem SiparisYonetimi'nde hem Satici'da var (Raporlanabilir arayüzü).
  let rapor = await siparisYonetimi.raporOlustur();

  for (const s of await listeyeCevir(await kullaniciYonetimi.saticilar())) {
    satirlar.push([
      await s.getMagazaAdi(),
      await s.getAd(),
      await s.getEmail(),
      await s.getOnayDurumu(),
      butonlar(
        buton("Onayla", function () { return onayDurumunuDegistir(s, true); }),
        buton("Reddet", function () { return onayDurumunuDegistir(s, false); })
      )
    ]);
    if (await s.onayliMi()) {
      rapor += "\n\n" + await s.raporOlustur();
    }
  }
  tabloyuDoldur("saticiTablosu", ["Mağaza", "Satıcı", "Email", "Durum", ""], satirlar, "Satıcı yok.");
  const bekleyenler = await kullaniciYonetimi.onayBekleyenSaticilar();
  bul("bekleyenEtiketi").textContent = "Onay bekleyen başvuru: " + await bekleyenler.size();
  bul("platformRaporu").textContent = rapor;
}

async function onayDurumunuDegistir(satici, onayla) {
  if (onayla) {
    await kullaniciYonetimi.saticiOnayla(satici);
  } else {
    await kullaniciYonetimi.saticiReddet(satici);
  }
  await sistem.verileriKaydet();
  await saticilariGoster();
}

async function kullaniciDetayi(k) {
  let detay = await k.toString() + "\n\n";
  const rol = await k.rolGetir();
  if (rol === "SATICI") {
    const urunler = await k.getUrunler();
    const gelenler = await k.getGelenSiparisler();
    detay += "Ürün sayısı: " + await urunler.size()
      + "\nGelen sipariş: " + await gelenler.size()
      + "\nNet kazanç: " + tl(await k.netKazanc());
  } else if (rol === "MUSTERI") {
    const siparisler = await k.getSiparisler();
    detay += "Sipariş sayısı: " + await siparisler.size();
  } else {
    detay += "Platform yöneticisi.";
  }
  await bilgiGoster(detay);
}

// ==================== BAŞLANGIÇ (Main) ====================

// Kayıtlı dosyaları siler; sayfa yeniden açılınca Java örnek verileri baştan oluşturur.
async function verileriSifirla() {
  if (!await onayIste("Bu tarayıcıdaki tüm değişiklikler silinip örnek veriler yüklensin mi?")) return;
  const File = await java.java.io.File;
  for (const ad of ["kullanicilar.txt", "urunler.txt", "siparisler.txt"]) {
    const dosya = await new File(VERI_KLASORU, ad);
    await dosya.delete();
  }
  location.reload();
}

function olaylariBagla() {
  gonderilince("girisFormu", girisYap);
  tiklaninca("kayitEkraninaGit", function () { ekranAc("kayit"); });
  for (const b of document.querySelectorAll("[data-email]")) {
    b.addEventListener("click", function () {
      bul("girisEmail").value = b.dataset.email;
      bul("girisSifre").value = b.dataset.sifre;
      calistir(girisYap);
    });
  }

  gonderilince("kayitFormu", kayitOl);
  tiklaninca("giriseDon", function () { ekranAc("giris"); });
  bul("musteriSecenegi").addEventListener("change", rolDegisti);
  bul("saticiSecenegi").addEventListener("change", rolDegisti);

  gonderilince("bakiyeFormu", bakiyeYukle);
  gonderilince("kelimeFormu", kelimeIleAra);
  gonderilince("kategoriFormu", kategoriIleAra);
  gonderilince("aralikFormu", fiyatAraligiIleAra);
  tiklaninca("tumunuGoster", tumunuGoster);
  tiklaninca("ucuzdanPahaliya", function () { return sirala(true); });
  tiklaninca("pahalidanUcuza", function () { return sirala(false); });
  tiklaninca("sepeteGit", sepetiGoster);
  tiklaninca("siparislereGit", siparisleriGoster);
  tiklaninca("siparisVer", siparisVer);
  for (const b of document.querySelectorAll(".alisveriseDon")) {
    b.addEventListener("click", function () { calistir(musteriEkraniniAc); });
  }

  gonderilince("urunFormu", urunKaydet);
  gonderilince("indirimFormu", indirimUygula);
  tiklaninca("formuTemizle", formuTemizle);
  bul("urunKategori").addEventListener("change", kategoriDegisti);

  for (const b of document.querySelectorAll(".cikis")) {
    b.addEventListener("click", function () { calistir(cikisYap); });
  }
  tiklaninca("verileriSifirla", verileriSifirla);
}

async function baslat() {
  bul("verileriSifirla").disabled = true;
  try {
    await cheerpjInit({ version: 17, status: "none" });
    // "/app" sitenin kök adresidir; GitHub Pages'te sayfa bir alt klasörde olduğu için onu da ekliyoruz.
    const klasor = new URL(".", location.href).pathname;
    java = await cheerpjRunLibrary("/app" + klasor + "eticaret.jar");

    const EticaretSistemi = await java.eticaret.servis.EticaretSistemi;
    sistem = await new EticaretSistemi(VERI_KLASORU);   // dosyalardan okur, yoksa örnek veri oluşturur
    kullaniciYonetimi = await sistem.getKullaniciYonetimi();
    urunYonetimi = await sistem.getUrunYonetimi();
    siparisYonetimi = await sistem.getSiparisYonetimi();

    for (const kategori of ["Elektronik", "Giyim", "Kitap"]) {
      bul("kategoriKutusu").append(new Option(kategori, kategori));
      bul("urunKategori").append(new Option(kategori, kategori));
    }
    olaylariBagla();
    bul("verileriSifirla").disabled = false;
    ekranAc("giris");
  } catch (e) {
    console.error(e);
    bul("yuklemeCubugu").hidden = true;
    bul("yuklemeMetni").textContent =
      "Java başlatılamadı. İnternet bağlantınızı kontrol edip sayfayı yenileyin. (" + await hataMetni(e) + ")";
  }
}

baslat();
