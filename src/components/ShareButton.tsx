import { Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';

interface Props {
  text: string;
  url?: string;
  variant?: 'icon' | 'full';
  className?: string;
}

export const ShareButton = ({ text, url, variant = 'icon', className }: Props) => {
  const shareUrl = url || (typeof window !== 'undefined' ? window.location.href : '');

  const handleShare = async () => {
    const fullText = `${text}\n\n${shareUrl}`;
    // Try native share first
    if (navigator.share) {
      try {
        await navigator.share({ text, url: shareUrl });
        return;
      } catch {
        // user cancelled — fall through to WhatsApp
      }
    }
    const wa = `https://wa.me/?text=${encodeURIComponent(fullText)}`;
    window.open(wa, '_blank');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
      toast({ title: '✅ Link copied!' });
    } catch {
      toast({ title: 'Copy failed', variant: 'destructive' });
    }
  };

  if (variant === 'icon') {
    return (
      <button
        onClick={handleShare}
        onContextMenu={(e) => { e.preventDefault(); handleCopy(); }}
        className={`p-2 rounded-full bg-card border border-border hover:bg-muted transition ${className || ''}`}
        aria-label="Share"
      >
        <Share2 className="w-4 h-4" />
      </button>
    );
  }

  return (
    <Button onClick={handleShare} className={className} variant="default">
      <Share2 className="w-4 h-4 mr-2" /> WhatsApp e Share করুন
    </Button>
  );
};
