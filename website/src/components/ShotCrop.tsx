// A real screenshot cropped to the top of the screen, peeking out of a tinted stage.
// The crop is a ratio of the box, so any pixel size or file works.
type Shot = { src: string; width: number; height: number };

export function ShotCrop({ shot, alt }: { shot: Shot; alt: string }) {
  return (
    <div className="shot">
      <div className="shot-screen">
        <img src={shot.src} width={shot.width} height={shot.height} alt={alt} loading="lazy" decoding="async" />
      </div>
    </div>
  );
}
