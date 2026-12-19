'use client';

import Image from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extensions';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, formStyles } from '@/components/ui/Field';
import type { MediaItem } from '@/features/media/model';
import { MediaPickerDialog } from '@/features/media/components/MediaPickerDialog';
import { cn } from '@/lib/cn';
import { isSafeContentHref } from '@/lib/url';
import proseStyles from './Prose.module.css';
import styles from './RichTextEditor.module.css';

/** Body images remember which media-library item they came from (data-media-id), so usage can be tracked. */
const LibraryImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      mediaId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-media-id'),
        renderHTML: (attributes) => (attributes.mediaId ? { 'data-media-id': attributes.mediaId } : {}),
      },
    };
  },
}).configure({ inline: false, allowBase64: true });

interface RichTextEditorProps {
  id: string;
  initialHtml: string;
  onChange: (html: string, textLength: number) => void;
  /** Called once with the editor's normalised HTML, so loading content never counts as a change. */
  onReady?: (html: string, textLength: number) => void;
  invalid?: boolean;
  describedBy?: string;
  labelledBy: string;
}

function ToolButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.tool}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      // Keep the text selection in the editor while clicking toolbar buttons.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({ id, initialHtml, onChange, onReady, invalid, describedBy, labelledBy }: RichTextEditorProps) {
  const onChangeRef = useRef(onChange);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onChangeRef.current = onChange;
    onReadyRef.current = onReady;
  });
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState<string>();
  const [pickerOpen, setPickerOpen] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        trailingNode: false,
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          protocols: ['http', 'https', 'mailto'],
          isAllowedUri: (url) => isSafeContentHref(url),
          HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
        },
      }),
      LibraryImage,
      Placeholder.configure({ placeholder: 'Start writing the article…' }),
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        id,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': labelledBy,
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        ...(invalid ? { 'aria-invalid': 'true' } : {}),
        class: proseStyles.prose,
      },
    },
    onCreate: ({ editor: e }) => {
      onReadyRef.current?.(e.isEmpty ? '' : e.getHTML(), e.getText().trim().length);
    },
    onUpdate: ({ editor: e }) => {
      onChangeRef.current(e.isEmpty ? '' : e.getHTML(), e.getText().trim().length);
    },
  });

  // Keep ARIA attributes in step with validation.
  useEffect(() => {
    if (!editor) return;
    editor.setOptions({
      editorProps: {
        attributes: {
          id,
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-labelledby': labelledBy,
          ...(describedBy ? { 'aria-describedby': describedBy } : {}),
          ...(invalid ? { 'aria-invalid': 'true' } : {}),
          class: proseStyles.prose,
        },
      },
    });
  }, [editor, id, invalid, describedBy, labelledBy]);

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            paragraph: e.isActive('paragraph'),
            h2: e.isActive('heading', { level: 2 }),
            h3: e.isActive('heading', { level: 3 }),
            bold: e.isActive('bold'),
            italic: e.isActive('italic'),
            underline: e.isActive('underline'),
            bullet: e.isActive('bulletList'),
            ordered: e.isActive('orderedList'),
            quote: e.isActive('blockquote'),
            link: e.isActive('link'),
            canUndo: e.can().undo(),
            canRedo: e.can().redo(),
            words: e.getText().trim() ? e.getText().trim().split(/\s+/).length : 0,
          }
        : null,
  });

  const openLinkDialog = () => {
    if (!editor) return;
    setLinkUrl((editor.getAttributes('link').href as string | undefined) ?? '');
    setLinkError(undefined);
    setLinkOpen(true);
  };

  const applyLink = () => {
    if (!editor) return;
    const url = linkUrl.trim();
    if (!url) {
      setLinkError('Enter a web address, or choose Remove link.');
      return;
    }
    if (!isSafeContentHref(url)) {
      setLinkError('Use a full https:// web address, a mailto: address or a site path starting with /. Script and data links are not allowed.');
      return;
    }
    const chain = editor.chain().focus().extendMarkRange('link');
    if (editor.state.selection.empty && !editor.isActive('link')) {
      // No text selected: insert the address as the link text.
      chain.insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] }).run();
    } else {
      chain.setLink({ href: url }).run();
    }
    setLinkOpen(false);
  };

  const insertImage = (media: MediaItem, alt: string) => {
    editor
      ?.chain()
      .focus()
      .insertContent({ type: 'image', attrs: { src: media.src, alt, title: media.credit || null, mediaId: media.id } })
      .run();
  };

  // Built only when a toolbar button is used: TipTap's focus() command focuses the editor as soon as it is called.
  const c = () => editor?.chain().focus();

  return (
    <div className={styles.wrapper} data-invalid={invalid || undefined}>
      <div className={styles.toolbar} role="toolbar" aria-label="Formatting" aria-controls={id}>
        <div className={styles.group}>
          <ToolButton label="Paragraph" pressed={!!state?.paragraph} onClick={() => c()?.setParagraph().run()}>
            <Pilcrow aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Heading 2" pressed={!!state?.h2} onClick={() => c()?.toggleHeading({ level: 2 }).run()}>
            H2
          </ToolButton>
          <ToolButton label="Heading 3" pressed={!!state?.h3} onClick={() => c()?.toggleHeading({ level: 3 }).run()}>
            H3
          </ToolButton>
        </div>
        <div className={styles.group}>
          <ToolButton label="Bold" pressed={!!state?.bold} onClick={() => c()?.toggleBold().run()}>
            <Bold aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Italic" pressed={!!state?.italic} onClick={() => c()?.toggleItalic().run()}>
            <Italic aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Underline" pressed={!!state?.underline} onClick={() => c()?.toggleUnderline().run()}>
            <UnderlineIcon aria-hidden="true" />
          </ToolButton>
        </div>
        <div className={styles.group}>
          <ToolButton label="Bulleted list" pressed={!!state?.bullet} onClick={() => c()?.toggleBulletList().run()}>
            <List aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Numbered list" pressed={!!state?.ordered} onClick={() => c()?.toggleOrderedList().run()}>
            <ListOrdered aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Quote" pressed={!!state?.quote} onClick={() => c()?.toggleBlockquote().run()}>
            <Quote aria-hidden="true" />
          </ToolButton>
        </div>
        <div className={styles.group}>
          <ToolButton label={state?.link ? 'Edit link' : 'Add link'} pressed={!!state?.link} onClick={openLinkDialog}>
            <Link2 aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Remove link" disabled={!state?.link} onClick={() => c()?.extendMarkRange('link').unsetLink().run()}>
            <Unlink aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Insert image from media library" onClick={() => setPickerOpen(true)}>
            <ImagePlus aria-hidden="true" />
          </ToolButton>
        </div>
        <div className={styles.group}>
          <ToolButton label="Undo" disabled={!state?.canUndo} onClick={() => c()?.undo().run()}>
            <Undo2 aria-hidden="true" />
          </ToolButton>
          <ToolButton label="Redo" disabled={!state?.canRedo} onClick={() => c()?.redo().run()}>
            <Redo2 aria-hidden="true" />
          </ToolButton>
        </div>
      </div>

      <div className={styles.content}>
        <EditorContent editor={editor} />
      </div>
      <div className={styles.footer}>
        <span>{state?.words ?? 0} words</span>
        <span>Links open in a new tab. Content is sanitised before preview and saving.</span>
      </div>

      <Dialog
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title={state?.link ? 'Edit link' : 'Add link'}
        description="Select text first to turn it into a link. Use descriptive text, not “click here”."
        footer={
          <>
            {state?.link && (
              <Button
                variant="dangerGhost"
                icon={<Unlink aria-hidden="true" />}
                onClick={() => {
                  editor?.chain().focus().extendMarkRange('link').unsetLink().run();
                  setLinkOpen(false);
                }}
              >
                Remove link
              </Button>
            )}
            <Button onClick={() => setLinkOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={applyLink}>
              Apply link
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyLink();
          }}
        >
          <Field id="link-url" label="Web address" hint="For example https://www.example.org/article" error={linkError}>
            {(control) => (
              <input
                {...control}
                data-autofocus
                className={cn(formStyles.control)}
                type="url"
                inputMode="url"
                autoComplete="off"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
              />
            )}
          </Field>
        </form>
      </Dialog>

      <MediaPickerDialog
        open={pickerOpen}
        mode="body"
        onClose={() => setPickerOpen(false)}
        onSelect={(media, alt) => {
          setPickerOpen(false);
          // Wait for the dialog to return focus before inserting at the cursor.
          window.setTimeout(() => insertImage(media, alt), 0);
        }}
      />
    </div>
  );
}
