import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** Stroke icon on a 24×24 grid; inherits the current text color and font size. */
function PathIcon({ paths, ...props }: IconProps & { paths: readonly string[] }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const P = {
  bolt: ['M13 2 4 14h7l-1 8 9-12h-7l1-8z'],
  cloud: ['M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 9.1 4.5 4.5 0 0 0 7 18z'],
  layers: ['M12 3 3 8l9 5 9-5-9-5z', 'M3 13l9 5 9-5'],
  wifi: [
    'M2 9a15 15 0 0 1 20 0',
    'M5 12.5a10 10 0 0 1 14 0',
    'M8.5 16a5 5 0 0 1 7 0',
    'M12 19.5h.01',
  ],
  wifiOff: [
    'M8.5 16a5 5 0 0 1 7 0',
    'M5 12.5a10 10 0 0 1 4.2-2.4',
    'M2 9a15 15 0 0 1 4.5-2.9',
    'M12 19.5h.01',
    'M3 3l18 18',
  ],
  chip: [
    'M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
    'M10 10h4v4h-4z',
    'M9 2v3',
    'M15 2v3',
    'M9 19v3',
    'M15 19v3',
    'M2 9h3',
    'M2 15h3',
    'M19 9h3',
    'M19 15h3',
  ],
  leaf: ['M5 19c0-8 6-14 15-14 0 9-6 15-14 15', 'M5 19l7-7'],
  plus: ['M12 5v14', 'M5 12h14'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
  refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  check: ['M5 12l5 5 9-10'],
  clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 7v5l3 2'],
  list: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
  arrowLeft: ['M19 12H5', 'M11 18l-6-6 6-6'],
  info: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 11v5', 'M12 8h.01'],
  alert: ['M12 3 2 20h20L12 3z', 'M12 10v4', 'M12 17h.01'],
  cards: [
    'M5 7h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z',
    'M8 4h11a2 2 0 0 1 2 2v10',
  ],
  notes: ['M6 3h9l4 4v14H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M14 3v5h5', 'M9 13h6', 'M9 17h4'],
  spark: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z'],
  upload: ['M12 15V4', 'M7 9l5-5 5 5', 'M5 15v4h14v-4'],
  quiz: [
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4',
    'M12 17h.01',
  ],
  x: ['M7 7l10 10', 'M17 7 7 17'],
  calendar: [
    'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
    'M4 10h16',
    'M8 3v4',
    'M16 3v4',
  ],
  camera: [
    'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z',
    'M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  ],
} as const;

export const BoltIcon = (props: IconProps) => <PathIcon paths={P.bolt} {...props} />;
export const CloudIcon = (props: IconProps) => <PathIcon paths={P.cloud} {...props} />;
export const LayersIcon = (props: IconProps) => <PathIcon paths={P.layers} {...props} />;
export const WifiIcon = (props: IconProps) => <PathIcon paths={P.wifi} {...props} />;
export const WifiOffIcon = (props: IconProps) => <PathIcon paths={P.wifiOff} {...props} />;
export const ChipIcon = (props: IconProps) => <PathIcon paths={P.chip} {...props} />;
export const LeafIcon = (props: IconProps) => <PathIcon paths={P.leaf} {...props} />;
export const PlusIcon = (props: IconProps) => <PathIcon paths={P.plus} {...props} />;
export const TrashIcon = (props: IconProps) => <PathIcon paths={P.trash} {...props} />;
export const RefreshIcon = (props: IconProps) => <PathIcon paths={P.refresh} {...props} />;
export const CloseIcon = (props: IconProps) => <PathIcon paths={P.close} {...props} />;
export const CheckIcon = (props: IconProps) => <PathIcon paths={P.check} {...props} />;
export const ClockIcon = (props: IconProps) => <PathIcon paths={P.clock} {...props} />;
export const ListIcon = (props: IconProps) => <PathIcon paths={P.list} {...props} />;
export const ArrowLeftIcon = (props: IconProps) => <PathIcon paths={P.arrowLeft} {...props} />;
export const InfoIcon = (props: IconProps) => <PathIcon paths={P.info} {...props} />;
export const AlertIcon = (props: IconProps) => <PathIcon paths={P.alert} {...props} />;
export const CardsIcon = (props: IconProps) => <PathIcon paths={P.cards} {...props} />;
export const NotesIcon = (props: IconProps) => <PathIcon paths={P.notes} {...props} />;
export const SparkIcon = (props: IconProps) => <PathIcon paths={P.spark} {...props} />;
export const UploadIcon = (props: IconProps) => <PathIcon paths={P.upload} {...props} />;
export const QuizIcon = (props: IconProps) => <PathIcon paths={P.quiz} {...props} />;
export const XIcon = (props: IconProps) => <PathIcon paths={P.x} {...props} />;
export const CameraIcon = (props: IconProps) => <PathIcon paths={P.camera} {...props} />;
export const CalendarIcon = (props: IconProps) => <PathIcon paths={P.calendar} {...props} />;

/** Kalan logo mark: an open notebook with a spark. */
export function LogoMark(props: IconProps) {
  return (
    <svg viewBox="0 0 32 32" width="1em" height="1em" aria-hidden="true" {...props}>
      <rect width="32" height="32" rx="9" fill="#0f766e" />
      <path
        d="M7.5 10.5c2.8-1.1 5.6-1 8.5.9 2.9-1.9 5.7-2 8.5-.9v11.2c-2.8-1.1-5.6-1-8.5.9-2.9-1.9-5.7-2-8.5-.9z"
        fill="none"
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M16 11.4v11.1" stroke="#fff" strokeWidth="1.8" />
      <path d="m24.5 3.5.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9z" fill="#fcd34d" />
    </svg>
  );
}
