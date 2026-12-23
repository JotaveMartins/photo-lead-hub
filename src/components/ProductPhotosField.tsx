import { useRef } from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MAX_PRODUCT_PHOTOS, type ProductPhoto } from "@/lib/productPhotos";

interface ProductPhotosFieldProps {
  photos: ProductPhoto[];
  onChange: (photos: ProductPhoto[]) => void;
  disabled?: boolean;
}

const ProductPhotosField = ({ photos, onChange, disabled }: ProductPhotosFieldProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const free = MAX_PRODUCT_PHOTOS - photos.length;

  const addFiles = (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length < files.length) toast.error("Envie somente imagens.");
    if (images.length > free) toast.info(`Cada item aceita até ${MAX_PRODUCT_PHOTOS} fotos.`);
    const added = images.slice(0, free).map((file) => ({ file, url: URL.createObjectURL(file) }));
    if (added.length) onChange([...photos, ...added]);
  };

  const remove = (photo: ProductPhoto) => {
    if (photo.file) URL.revokeObjectURL(photo.url);
    onChange(photos.filter((p) => p !== photo));
  };

  return (
    <div className="space-y-2">
      <Label htmlFor="service-fotos">Fotos <span className="text-xs text-muted-foreground">até {MAX_PRODUCT_PHOTOS}</span></Label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {photos.map((photo, i) => (
          <div key={photo.url} className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted">
            <img src={photo.url} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="absolute right-1 top-1 h-10 w-10"
                  aria-label={`Remover foto ${i + 1}`}
                  disabled={disabled}
                  onClick={() => remove(photo)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Remover foto</TooltipContent>
            </Tooltip>
          </div>
        ))}
        {free > 0 && (
          <Button
            type="button"
            variant="outline"
            className="aspect-square h-full w-full flex-col gap-2 border-dashed text-muted-foreground"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus className="h-5 w-5" />
            Adicionar foto
          </Button>
        )}
      </div>
      <input
        id="service-fotos"
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          addFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <p className="text-xs text-muted-foreground">A primeira foto é a capa. A IA de atendimento envia as fotos quando indicar o item no WhatsApp.</p>
    </div>
  );
};

export default ProductPhotosField;
