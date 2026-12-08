import { createContext, useCallback, useContext, useEffect, useState } from "react";

interface MobileNavContextValue {
  navOpen: boolean;
  openNav: () => void;
  closeNav: () => void;
  toggleNav: () => void;
}

const MobileNavContext = createContext<MobileNavContextValue>({
  navOpen: false,
  openNav: () => {},
  closeNav: () => {},
  toggleNav: () => {},
});

export function MobileNavProvider({ children }: { children: React.ReactNode }) {
  const [navOpen, setNavOpen] = useState(false);

  const openNav = useCallback(() => setNavOpen(true), []);
  const closeNav = useCallback(() => setNavOpen(false), []);
  const toggleNav = useCallback(() => setNavOpen((v) => !v), []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setNavOpen(false);
      }
    }
    function handleResize() {
      if (window.innerWidth >= 768) {
        setNavOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <MobileNavContext.Provider value={{ navOpen, openNav, closeNav, toggleNav }}>
      {children}
    </MobileNavContext.Provider>
  );
}

export function useMobileNav() {
  return useContext(MobileNavContext);
}
