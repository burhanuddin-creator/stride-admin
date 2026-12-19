import { Archive, CheckCircle2, ExternalLink, FileText, ImageOff, PenLine, Star } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import type { MediaItem } from '@/features/media/model';
import { KIND_LABELS, STATUS_LABELS, type ArticleKind, type ArticleStatus } from '../model';
import styles from './ArticleBits.module.css';

export function StatusBadge({ status }: { status: ArticleStatus }) {
  if (status === 'published') {
    return (
      <Badge tone="success" icon={<CheckCircle2 aria-hidden="true" />}>
        {STATUS_LABELS.published}
      </Badge>
    );
  }
  if (status === 'archived') {
    return (
      <Badge tone="neutral" icon={<Archive aria-hidden="true" />}>
        {STATUS_LABELS.archived}
      </Badge>
    );
  }
  return (
    <Badge tone="warning" icon={<PenLine aria-hidden="true" />}>
      {STATUS_LABELS.draft}
    </Badge>
  );
}

export function KindBadge({ kind }: { kind: ArticleKind }) {
  return kind === 'external' ? (
    <Badge tone="clay" icon={<ExternalLink aria-hidden="true" />}>
      {KIND_LABELS.external}
    </Badge>
  ) : (
    <Badge tone="teal" icon={<FileText aria-hidden="true" />}>
      {KIND_LABELS.original}
    </Badge>
  );
}

export function FeaturedBadge() {
  return (
    <Badge tone="clay" icon={<Star aria-hidden="true" />}>
      Featured
    </Badge>
  );
}

/** Decorative cover thumbnail (the row's title names the article). */
export function CoverThumb({ media, className }: { media: MediaItem | undefined; className?: string }) {
  if (!media) {
    return (
      <span className={cn(styles.thumb, styles.thumbEmpty, className)} title="No cover image">
        <ImageOff aria-hidden="true" />
        <span className="visually-hidden">No cover image</span>
      </span>
    );
  }
  return <img className={cn(styles.thumb, className)} src={media.src} alt="" width={72} height={48} loading="lazy" />;
}
