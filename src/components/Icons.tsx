import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="icon"
      {...props}
    >
      {children}
    </svg>
  );
}

export const PlusIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M8 3v10M3 8h10" />
  </Icon>
);

export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </Icon>
);

export const MoreIcon = (p: IconProps) => (
  <Icon {...p} fill="currentColor" stroke="none">
    <circle cx="3.5" cy="8" r="1.3" />
    <circle cx="8" cy="8" r="1.3" />
    <circle cx="12.5" cy="8" r="1.3" />
  </Icon>
);

export const SunIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="8" cy="8" r="2.8" />
    <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.06 1.06M11.54 11.54l1.06 1.06M3.4 12.6l1.06-1.06M11.54 4.46l1.06-1.06" />
  </Icon>
);

export const MoonIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M13.5 9.6A5.75 5.75 0 0 1 6.4 2.5a5.75 5.75 0 1 0 7.1 7.1z" />
  </Icon>
);

export const FolderOpenIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M1.75 12.5V3.75c0-.55.45-1 1-1h3.3l1.5 1.5h4.7c.55 0 1 .45 1 1V6.5" />
    <path d="M1.75 12.5l1.9-5.3c.14-.4.52-.7.95-.7h9.65l-2 5.4c-.15.4-.52.6-.94.6H1.75z" />
  </Icon>
);

export const NewBoardIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="1.75" y="2.25" width="12.5" height="11.5" rx="1.5" />
    <path d="M6 2.25v11.5M10 2.25V8" />
    <path d="M12 10v4M10 12h4" />
  </Icon>
);

export const TrashIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.1c.04.5.46.9 1 .9h4.6c.54 0 .96-.4 1-.9L12 4" />
  </Icon>
);

export const PencilIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10.5 2.5l3 3L5.5 13.5H2.5v-3z" />
  </Icon>
);

export const DescriptionIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M2.5 4h11M2.5 8h11M2.5 12h7" />
  </Icon>
);

export const ChecklistIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2" />
    <path d="M5 8.2l2 2 4-4.4" />
  </Icon>
);

export const SettingsIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12.81 6.30 L14.62 6.66 L14.62 9.34 L12.81 9.70 L12.60 10.20 L13.63 11.73 L11.73 13.63 L10.20 12.60 L9.70 12.81 L9.34 14.62 L6.66 14.62 L6.30 12.81 L5.80 12.60 L4.27 13.63 L2.37 11.73 L3.40 10.20 L3.19 9.70 L1.38 9.34 L1.38 6.66 L3.19 6.30 L3.40 5.80 L2.37 4.27 L4.27 2.37 L5.80 3.40 L6.30 3.19 L6.66 1.38 L9.34 1.38 L9.70 3.19 L10.20 3.40 L11.73 2.37 L13.63 4.27 L12.60 5.80Z" />
    <circle cx="8" cy="8" r="2.1" />
  </Icon>
);

export const MinusIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 8h10" />
  </Icon>
);
