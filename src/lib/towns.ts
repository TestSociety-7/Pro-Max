// Towns for the suggestions under «المدينة / البلدة»: Arabic|Hebrew|English, one per line.
// Picking one also picks the delivery area. Jerusalem has no area here: the customer chooses it.
// Loaded only when the customer reaches the field; any other town can still be typed.
export type Town = { names: string[]; zone: "inside" | "westbank" | "" };

const INSIDE = `
الناصرة|נצרת|Nazareth
نوف هجليل|נוף הגליל|Nof HaGalil
أم الفحم|אום אל-פחם|Umm al-Fahm
الطيبة|טייבה|Tayibe
الطيرة|טירה|Tira
قلنسوة|קלנסווה|Qalansawe
كفر قاسم|כפר קאסם|Kafr Qasim
كفر برا|כפר ברא|Kafr Bara
جلجولية|ג'לג'וליה|Jaljulia
زيمر|זמר|Zemer
باقة الغربية|באקה אל-גרבייה|Baqa al-Gharbiyye
جت المثلث|ג'ת|Jatt
عرعرة|ערערה|Ar'ara
كفر قرع|כפר קרע|Kafr Qara
معاوية|מועאוויה|Mu'awiya
مصمص|מוסמוס|Musmus
ميسر|מייסר|Meiser
برطعة|ברטעה|Barta'a
سخنين|סח'נין|Sakhnin
عرابة البطوف|עראבה|Arraba
دير حنا|דיר חנא|Deir Hanna
طمرة|טמרה|Tamra
شفاعمرو|שפרעם|Shefa-Amr
كابول|כאבול|Kabul
شعب|שעב|Sha'ab
مجد الكروم|מג'ד אל-כרום|Majd al-Krum
البعنة|בענה|Bi'ina
دير الأسد|דיר אל-אסד|Deir al-Asad
نحف|נחף|Nahf
الرامة|ראמה|Rameh
ساجور|סאג'ור|Sajur
بيت جن|בית ג'ן|Beit Jann
المغار|מע'אר|Maghar
عيلبون|עיילבון|Eilabun
كفر كنا|כפר כנא|Kafr Kanna
المشهد|משהד|Mashhad
الرينة|ריינה|Reineh
يافة الناصرة|יפיע|Yafa an-Naseriyye
عيلوط|עילוט|Ilut
عين ماهل|עין מאהל|Ein Mahil
إكسال|אכסאל|Iksal
دبورية|דבוריה|Daburiyya
كفر مندا|כפר מנדא|Kafr Manda
بئر المكسور|ביר אל-מכסור|Bir al-Maksur
عبلين|אעבלין|I'billin
طرعان|טורעאן|Tur'an
البعينة نجيدات|בועיינה-נוג'ידאת|Bu'eine Nujeidat
بسمة طبعون|בסמת טבעון|Basmat Tab'un
كفر ياسيف|כפר יאסיף|Kafr Yasif
أبو سنان|אבו סנאן|Abu Sinan
جديدة المكر|ג'דיידה-מכר|Jadeidi-Makr
يركا|ירכא|Yarka
جولس|ג'וליס|Julis
كسرى سميع|כסרא-סמיע|Kisra-Sumei
يانوح جت|ינוח-ג'ת|Yanuh-Jat
المزرعة|מזרעה|Mazra'a
معليا|מעיליא|Mi'ilya
ترشيحا|תרשיחא|Tarshiha
معلوت|מעלות|Ma'alot
فسوطة|פסוטה|Fassuta
حرفيش|חורפיש|Hurfeish
الجش|ג'ש|Jish
كفر كما|כפר כמא|Kfar Kama
طوبا الزنغرية|טובא-זנגרייה|Tuba-Zangariyye
مجدل شمس|מג'דל שמס|Majdal Shams
دالية الكرمل|דאלית אל-כרמל|Daliyat al-Karmel
عسفيا|עוספיא|Isfiya
الفريديس|פוריידיס|Fureidis
جسر الزرقاء|ג'סר א-זרקא|Jisr az-Zarqa
حيفا|חיפה|Haifa
عكا|עכו|Acre
نهاريا|נהריה|Nahariya
كرميئيل|כרמיאל|Karmiel
طبريا|טבריה|Tiberias
صفد|צפת|Safed
كريات شمونة|קריית שמונה|Kiryat Shmona
العفولة|עפולה|Afula
بيسان|בית שאן|Beit She'an
مجدال هعيمك|מגדל העמק|Migdal HaEmek
يوكنعام|יקנעם|Yokneam
كريات آتا|קריית אתא|Kiryat Ata
كريات بياليك|קריית ביאליק|Kiryat Bialik
كريات يام|קריית ים|Kiryat Yam
كريات موتسكين|קריית מוצקין|Kiryat Motzkin
نيشر|נשר|Nesher
الخضيرة|חדרה|Hadera
نتانيا|נתניה|Netanya
كفار سابا|כפר סבא|Kfar Saba
رعنانا|רעננה|Ra'anana
هرتسليا|הרצליה|Herzliya
هود هشارون|הוד השרון|Hod HaSharon
راس العين|ראש העין|Rosh HaAyin
بيتح تكفا|פתח תקווה|Petah Tikva
تل أبيب|תל אביב|Tel Aviv
يافا|יפו|Jaffa
رمات غان|רמת גן|Ramat Gan
بني براك|בני ברק|Bnei Brak
حولون|חולון|Holon
بات يام|בת ים|Bat Yam
ريشون لتسيون|ראשון לציון|Rishon LeZion
رحوفوت|רחובות|Rehovot
اللد|לוד|Lod
الرملة|רמלה|Ramla
موديعين|מודיעין|Modi'in
بيت شيمش|בית שמש|Beit Shemesh
أبو غوش|אבו גוש|Abu Ghosh
أسدود|אשדוד|Ashdod
عسقلان|אשקלון|Ashkelon
كريات غات|קריית גת|Kiryat Gat
بئر السبع|באר שבע|Be'er Sheva
رهط|רהט|Rahat
تل السبع|תל שבע|Tel as-Sabi
كسيفة|כסייפה|Kuseife
عرعرة النقب|ערערה-בנגב|Ar'arat an-Naqab
اللقية|לקייה|Lakiya
حورة|חורה|Hura
شقيب السلام|שגב-שלום|Segev Shalom
ديمونا|דימונה|Dimona
إيلات|אילת|Eilat`;

const WESTBANK = `
رام الله|רמאללה|Ramallah
البيرة|אל-בירה|Al-Bireh
بيتونيا|ביתוניא|Beitunia
بيرزيت|ביר זית|Birzeit
سلواد|סילוואד|Silwad
نعلين|נעלין|Ni'lin
كفر عقب|כפר עקב|Kafr Aqab
قلنديا|קלנדיה|Qalandia
الرام|א-ראם|Ar-Ram
العيزرية|אל-עיזרייה|Al-Eizariya
أبو ديس|אבו דיס|Abu Dis
عناتا|ענתא|Anata
حزما|חיזמא|Hizma
بدو|בידו|Biddu
نابلس|שכם|Nablus
حوارة|חווארה|Huwara
بيتا|ביתא|Beita
عصيرة الشمالية|עצירה א-שמאלייה|Asira ash-Shamaliya
سبسطية|סבסטיה|Sebastia
جنين|ג'נין|Jenin
قباطية|קבאטיה|Qabatiya
يعبد|יעבד|Ya'bad
اليامون|אל-יאמון|Al-Yamun
عرابة جنين|עראבה (ג'נין)|Arraba (Jenin)
جبع|ג'בע|Jaba
طولكرم|טולכרם|Tulkarm
عنبتا|ענבתא|Anabta
عتيل|עתיל|Attil
قفين|קפין|Qaffin
دير الغصون|דיר אל-ע'צון|Deir al-Ghusun
قلقيلية|קלקיליה|Qalqilya
عزون|עזון|Azzun
حبلة|חבלה|Habla
سلفيت|סלפית|Salfit
بديا|בידיא|Biddya
كفر الديك|כפר א-דיכ|Kafr ad-Dik
طوباس|טובאס|Tubas
طمون|טמון|Tammun
أريحا|יריחו|Jericho
العوجا|עוג'ה|Al-Auja
بيت لحم|בית לחם|Bethlehem
بيت جالا|בית ג'אלא|Beit Jala
بيت ساحور|בית סאחור|Beit Sahour
الدوحة|א-דוחה|Ad-Doha
الخضر|אל-ח'דר|Al-Khader
الخليل|חברון|Hebron
يطا|יטא|Yatta
دورا|דורא|Dura
الظاهرية|א-ד'אהרייה|Ad-Dhahiriya
حلحول|חלחול|Halhul
سعير|סעיר|Sa'ir
بني نعيم|בני נעים|Bani Na'im
السموع|א-סמוע|As-Samu
إذنا|אידנא|Idna
ترقوميا|תרקומיא|Tarqumiya
بيت أمر|בית אומר|Beit Ummar
صوريف|צוריף|Surif
بيت أولا|בית אולא|Beit Ula
الشيوخ|א-שיוח'|Ash-Shuyukh`;

const list = (text: string, zone: Town["zone"]): Town[] =>
  text
    .trim()
    .split("\n")
    .map((l) => ({ names: l.split("|"), zone }));

export const TOWNS: Town[] = [...list(INSIDE, "inside"), ...list(WESTBANK, "westbank"), ...list("القدس|ירושלים|Jerusalem", "")];
