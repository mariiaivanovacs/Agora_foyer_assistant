// Foyer custom icon set: 24px grid, 1.8 stroke, round caps, one filled dot as the brand signature.
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 20): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
});

export const IconDoor = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M5 21V11a7 7 0 0 1 14 0v10" /><path d="M9 15.5l2 2 4-4.5" /></svg>);
export const IconHelp = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M12 3a7 7 0 0 0-7 7v5l-2 4h18l-2-4v-5a7 7 0 0 0-7-7z" /><circle cx="12" cy="11" r="2" fill="currentColor" stroke="none" /></svg>);
export const IconAsk = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 5h16v11H10l-4 4v-4H4z" /><circle cx="12" cy="10.5" r="1.6" fill="currentColor" stroke="none" /></svg>);
export const IconSign = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M12 3v18M6 6h11l2 2.5L17 11H6zM18 13H8l-2 2.5L8 18h10" /></svg>);
export const IconFind = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></svg>);
export const IconHorn = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 10v4h3l8 4V6L7 10z" /><path d="M18.5 9.5a3.5 3.5 0 0 1 0 5" /></svg>);
export const IconPoint = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 21V11a8 8 0 0 1 16 0v10" /><circle cx="12" cy="15" r="2" fill="currentColor" stroke="none" /></svg>);
export const IconDone = ({ size, ...p }: P) => (<svg {...base(size)} strokeWidth={2.2} {...p}><path d="M5 12.5l4.5 4.5L19 7" /></svg>);
export const IconFail = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M9 9l6 6M15 9l-6 6" /></svg>);
export const IconPeople = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 20a6 6 0 0 1 12 0" /><circle cx="17.5" cy="9" r="2.4" /><path d="M16 14.2a4.8 4.8 0 0 1 5 5" /></svg>);
export const IconWait = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></svg>);
export const IconUpdate = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>);
export const IconChart = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 20V4M4 20h16" /><path d="M8 16l4-5 3 3 5-7" /></svg>);
export const IconEye = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" /></svg>);
export const IconEyeOff = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 4l16 16" /><path d="M9.9 5.8A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.3 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1" /><path d="M10 10.2a2.6 2.6 0 0 0 3.7 3.6" /></svg>);
export const IconSend = ({ size, ...p }: P) => (<svg {...base(size)} {...p}><path d="M4 12l16-8-6 16-3-7z" /></svg>);
export const IconQr = ({ size = 20, ...p }: P) => (
  <svg width={size} height={size} viewBox="0 0 21 21" aria-hidden {...p}>
    <path fill="currentColor" d="M0 0h7v7H0zM1 1v5h5V1zM2 2h3v3H2zM14 0h7v7h-7zM15 1v5h5V1zM16 2h3v3h-3zM0 14h7v7H0zM1 15v5h5v-5zM2 16h3v3H2zM9 0h2v2H9zM8 3h3v2H8zM12 4h1v3h-1zM9 7h2v2H9zM0 9h2v1H0zM3 8h3v2H3zM7 10h3v2H7zM11 9h3v2h-3zM15 8h2v3h-2zM18 9h3v2h-3zM9 13h2v3H9zM12 12h3v2h-3zM16 13h2v2h-2zM19 13h2v4h-2zM8 18h3v3H8zM12 16h2v2h-2zM15 17h3v2h-3zM13 19h2v2h-2zM19 19h2v2h-2z" />
  </svg>
);
/** A small solid person, used to show headcounts. */
export const Person = ({ size = 14, ...p }: P) => (
  <svg width={size} height={size} viewBox="0 0 12 14" aria-hidden {...p}>
    <circle cx="6" cy="3.2" r="2.7" fill="currentColor" />
    <path d="M1 13.5v-2.8A4 4 0 0 1 5 6.7h2a4 4 0 0 1 4 4v2.8z" fill="currentColor" />
  </svg>
);
