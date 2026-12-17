type Props = { src: string; alt: string; width: number; height: number };

export function PhoneFrame({ src, alt, width, height }: Props) {
  return (
    <div className="phone">
      <img className="phone__img" src={src} alt={alt} width={width} height={height} loading="eager" decoding="async" />
    </div>
  );
}
