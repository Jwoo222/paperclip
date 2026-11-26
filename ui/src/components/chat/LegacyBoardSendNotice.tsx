import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";

export function LegacyBoardSendNotice({ onDiscard }: { onDiscard: () => void }) {
  const { t } = useTranslation();
  return <AlertDialog>
    <AlertDialogTrigger asChild>
      <Button size="sm" variant="outline">{t("upgrade1126A03.legacyBoardSendNotice.trigger")}</Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{t("upgrade1126A03.legacyBoardSendNotice.title")}</AlertDialogTitle>
        <AlertDialogDescription>
          {t("upgrade1126A03.legacyBoardSendNotice.description")}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{t("upgrade1126A03.legacyBoardSendNotice.keep")}</AlertDialogCancel>
        <AlertDialogAction onClick={onDiscard}>{t("upgrade1126A03.legacyBoardSendNotice.discard")}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
