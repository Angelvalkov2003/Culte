/** Снимки от салона в public/gallery. Размерите са реалните в пиксели (за next/image и масонри мрежата). */
export type GalleryPhoto = { src: string; w: number; h: number; alt: string };

/** Една двойка за плъзгача „преди / след“ най-горе на страницата. */
export const BEFORE_AFTER = {
  before: { src: "/gallery/before.jpg", w: 1206, h: 1608, alt: "Червен той пудел преди подстригване, с рошава козина" },
  after: { src: "/gallery/after.jpg", w: 1205, h: 1756, alt: "Същият червен той пудел след подстригване в Animal House" },
} as const;

/**
 * Всички jpg/jpeg от public/gallery (без before/after — те са в BEFORE_AFTER).
 * Редът е визуален: вертикални и хоризонтални колажи се редуват в масонри мрежата.
 */
export const GALLERY: GalleryPhoto[] = [
  { src: "/gallery/yorkie-before-after-tie.jpg", w: 1206, h: 1206, alt: "Йоркширски териер преди и след груминг, със зелена вратовръзка на точки" },
  { src: "/gallery/89620BD0-65FA-4810-8642-91979DC5BDFE.jpg", w: 1154, h: 835, alt: "Малтийска болонка преди и след груминг" },
  { src: "/gallery/008C6561-1DD1-43C9-A42A-0FE4906C38A4.jpg", w: 1206, h: 1685, alt: "Кафяв пудел след груминг, с папийонка за Хелоуин" },
  { src: "/gallery/16EAEB7B5-E297-4575-8EEB-42BEEAB650D1.jpeg", w: 1206, h: 1177, alt: "Кафяв йоркширски териер преди и след груминг, с черна панделка" },
  { src: "/gallery/IMG_5336.jpg", w: 1206, h: 1025, alt: "Пудел преди и след подстригване" },
  { src: "/gallery/477D545E-5795-451E-B9F5-07513D0F0850.jpg", w: 1148, h: 738, alt: "Йоркширски териер преди и след груминг" },
  { src: "/gallery/583E5A6A-784F-45EE-ADB0-2728FC41B0C8.jpg", w: 1205, h: 1504, alt: "Бежов померан преди и след груминг — изглед отпред и в профил" },
  { src: "/gallery/cat.jpg", w: 1206, h: 1608, alt: "Сива котка след подстригване в салона" },
  { src: "/gallery/23690ACE7-ABF9-46FD-A376-8931C83D3BB6.jpeg", w: 1206, h: 1159, alt: "Светъл малтипу преди и след груминг с мечешка прическа" },
  { src: "/gallery/BD662B50-08C2-446E-BE0C-70660435FA9C.jpg", w: 1238, h: 778, alt: "Йоркширски териер преди и след, с панделка" },
  { src: "/gallery/IMG_5333.jpg", w: 1206, h: 881, alt: "Йоркширски териер преди и след подстригване" },
  { src: "/gallery/9F1CC1F9-08FC-455A-AB61-3027E3F50056.jpg", w: 1205, h: 821, alt: "Бяла малтийска болонка преди и след груминг" },
  { src: "/gallery/EF1F277F-45F1-47D4-A0BD-CACDC3966FE1.jpg", w: 1222, h: 786, alt: "Йоркширски териер с дълга козина преди и след груминг" },
  { src: "/gallery/IMG_5335.jpg", w: 1206, h: 1078, alt: "Йоркширски териер преди и след, с къса козина" },
  { src: "/gallery/IMG_5342.jpg", w: 1206, h: 899, alt: "Йоркширски териер преди и след, с червена панделка" },
];

/** Снимка по име на файла — за места, които сочат конкретна снимка (не зависят от реда в GALLERY). */
export function galleryPhoto(file: string): GalleryPhoto {
  const p = GALLERY.find((x) => x.src.endsWith(`/${file}`));
  if (!p) throw new Error(`Няма снимка ${file} в GALLERY`);
  return p;
}
export const HALLOWEEN_PHOTO = galleryPhoto("008C6561-1DD1-43C9-A42A-0FE4906C38A4.jpg");
export const CAT_PHOTO = galleryPhoto("cat.jpg");
