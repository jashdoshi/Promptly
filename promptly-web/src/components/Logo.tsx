interface LogoProps {
  collapsed?: boolean;
}

const Logo = ({ collapsed = false }: LogoProps) => {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/promptly_logo_light.png"
        alt="Promptly"
        className="h-7 w-7 shrink-0 select-none block dark:hidden"
        draggable={false}
      />
      <img
        src="/promptly_logo.png"
        alt="Promptly"
        className="h-7 w-7 shrink-0 select-none hidden dark:block"
        draggable={false}
      />
      <span className={collapsed ? "hidden" : "text-xl font-medium text-brand-gray-light tracking-tight transition-colors"}>
        promptly
      </span>
    </div>
  );
};

export default Logo;
