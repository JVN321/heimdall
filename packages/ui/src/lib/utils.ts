import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * `clsx` + `tailwind-merge`, taught about the `.hd-ui-*` class groups so
 * variant/size/tone conflicts resolve last-wins exactly like Tailwind classes.
 */
const twMerge = extendTailwindMerge<
  | "hd-ui-btn-variant"
  | "hd-ui-btn-size"
  | "hd-ui-badge-variant"
  | "hd-ui-card-tone"
  | "hd-ui-progress-tone"
>({
  extend: {
    classGroups: {
      "hd-ui-btn-variant": [
        {
          "hd-ui-btn": [
            "default",
            "primary",
            "secondary",
            "outline",
            "ghost",
            "destructive",
            "danger",
            "quiet",
            "link",
          ],
        },
      ],
      "hd-ui-btn-size": [{ "hd-ui-btn": ["size-md", "size-sm", "size-lg", "size-icon"] }],
      "hd-ui-badge-variant": [
        {
          "hd-ui-badge": [
            "default",
            "secondary",
            "outline",
            "destructive",
            "success",
            "orange",
            "blue",
            "red",
            "green",
            "yellow",
            "quiet",
          ],
        },
      ],
      "hd-ui-card-tone": [
        {
          "hd-ui-card": [
            "tone-plain",
            "tone-orange",
            "tone-yellow",
            "tone-blue",
            "tone-red",
            "tone-green",
            "flat",
          ],
        },
      ],
      "hd-ui-progress-tone": [
        { "hd-ui-progress": ["tone-orange", "tone-yellow", "tone-blue", "tone-red", "tone-green", "tone-ink"] },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
