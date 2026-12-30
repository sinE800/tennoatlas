/** Pied de page discret, aligné sur le contenu principal. */
export function Footer() {
  return (
    <footer className="mt-8 flex flex-col gap-1.5 border-t border-white/[0.06] pb-6 pt-4 text-[11px] leading-relaxed text-slate-400 md:flex-row md:items-center md:justify-between md:gap-6">
      <p className="shrink-0">
        <span className="font-display text-xs font-semibold tracking-tight text-slate-300">
          Tenno<span className="text-gradient-gold">Atlas</span>
        </span>{' '}
        <span className="text-slate-400">·</span> v0.0.2 <span className="text-slate-400">·</span> Compagnon communautaire open source
      </p>
      <p className="max-w-3xl text-[10.5px] text-slate-400 md:text-right">
        Données : WFCD / WarframeStatus et Warframe Market. Aucune lecture mémoire ni injection dans le jeu. Non affilié à
        Digital Extremes.
      </p>
    </footer>
  );
}
