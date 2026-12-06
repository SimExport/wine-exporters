import { useTranslation } from "react-i18next";
import { ArrowDownToLine } from "lucide-react";

const GUIDE = "/guides/wineexporters-connexion-ia.pdf";

export function AiAnnouncement() {
  const { i18n } = useTranslation();
  const en = i18n.language?.startsWith("en");

  return (
    <aside aria-label={en ? "Product announcement" : "Annonce produit"} className="bg-[#C8F031] text-[#2A0D10]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-[13px] leading-snug sm:flex-nowrap">
        <span className="font-semibold">
          <strong className="font-extrabold">{en ? "New · " : "Nouveau · "}</strong>
          {en ? "Connect WineExporters to your AI assistant (beta)." : "Connectez WineExporters à votre assistant IA (bêta)."}
        </span>
        <a href={GUIDE} download="WineExporters-Guide-connexion-IA.pdf" className="inline-flex shrink-0 items-center gap-1.5 rounded-sm font-bold underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ color: "#2A0D10" }}>
          <ArrowDownToLine aria-hidden="true" className="h-3.5 w-3.5" />
          {en ? "Download the guide (FR)" : "Télécharger le guide"}
        </a>
      </div>
    </aside>
  );
}
