type Props = { src: string; alt: string; width: number; height: number; lazy?: boolean };

export function PhoneFrame({ src, alt, width, height, lazy }: Props) {
  return (
    <div className="phone">
      <img className="phone__img" src={src} alt={alt} width={width} height={height} loading={lazy ? "lazy" : "eager"} decoding="async" />
    </div>
  );
}
