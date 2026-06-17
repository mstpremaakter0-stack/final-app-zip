import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { usePlatformSettings } from '@/hooks/usePlatformSettings';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialTab?: 'terms' | 'refund';
}

export const PolicyModal = ({ open, onOpenChange, initialTab = 'terms' }: Props) => {
  const { data: settings } = usePlatformSettings();
  const terms = settings?.terms_text?.trim() || 'Terms & Conditions এখনো set করা হয়নি।';
  const refund = settings?.refund_policy_text?.trim() || 'Refund Policy এখনো set করা হয়নি।';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Policies & Legal</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue={initialTab} className="flex-1 min-h-0 flex flex-col">
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="terms">Terms</TabsTrigger>
            <TabsTrigger value="refund">Refund Policy</TabsTrigger>
          </TabsList>
          <TabsContent value="terms" className="flex-1 min-h-0 mt-3">
            <ScrollArea className="h-[55vh] pr-3">
              <p className="text-sm whitespace-pre-wrap leading-relaxed text-foreground">{terms}</p>
            </ScrollArea>
          </TabsContent>
          <TabsContent value="refund" className="flex-1 min-h-0 mt-3">
            <ScrollArea className="h-[55vh] pr-3">
              <p className="text-sm whitespace-pre-wrap leading-relaxed text-foreground">{refund}</p>
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};

interface NoteProps {
  /** action verb shown in the consent line, e.g. "নাম্বার দিলে", "Sign up করলে", "Load করলে" */
  action?: string;
  className?: string;
}

export const PolicyAgreementNote = ({ action = 'এগিয়ে গেলে', className = '' }: NoteProps) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'terms' | 'refund'>('terms');
  const openWith = (t: 'terms' | 'refund') => { setTab(t); setOpen(true); };
  return (
    <>
      <p className={`text-[10px] leading-snug text-muted-foreground ${className}`}>
        {action} আপনি আমাদের{' '}
        <button
          type="button"
          onClick={() => openWith('terms')}
          className="underline text-primary hover:opacity-80"
        >
          Terms
        </button>{' '}
        ও{' '}
        <button
          type="button"
          onClick={() => openWith('refund')}
          className="underline text-primary hover:opacity-80"
        >
          Refund Policy
        </button>{' '}
        মেনে নিচ্ছেন।
      </p>
      <PolicyModal open={open} onOpenChange={setOpen} initialTab={tab} />
    </>
  );
};

export default PolicyAgreementNote;
