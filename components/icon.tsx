import type { ComponentProps, ComponentType } from "react";
import type { LucideProps } from "lucide-react";

type IconProps = Omit<ComponentProps<"svg">, "ref"> & {
  as: ComponentType<LucideProps>;
  strokeWidth?: number;
};

export function Icon({ as: Component, strokeWidth = 1.25, ...rest }: IconProps) {
  return <Component strokeWidth={strokeWidth} {...rest} />;
}
