type Props = {
  id: string;
  title: string;
  mark: 'orbit' | 'mirror' | 'stack' | 'tools' | 'meet' | 'keys';
};

const marks = {
  orbit: 'M16 4c6.6 0 12 5.4 12 12s-5.4 12-12 12S4 22.6 4 16 9.4 4 16 4Zm0 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
  mirror: 'M27 5C13 6 16 15 5 16c11 1 8 10 22 11M16 3v26',
  stack: 'M16 4 29 11 16 18 3 11ZM3 17l13 7 13-7M3 23l13 6 13-6',
  tools: 'M5 9h13m6 0h3M5 23h3m6 0h13M21 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM11 20a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  meet: 'M12 7a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm8 0a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  keys: 'M4 7h24v18H4ZM12 7v18M20 7v18M10.5 7v9h3V7M18.5 7v9h3V7',
};

export default function SectionHeading({ id, title, mark }: Props) {
  return (
    <h2 id={id} className="heading">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d={marks[mark]} />
      </svg>
      {title}
    </h2>
  );
}
