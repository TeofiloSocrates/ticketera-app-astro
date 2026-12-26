//src/actions/normalizeImage.ts
//Convierte una imagen a un formato normalizado usando canvas
export async function normalizeImage(file: File, quality = 0.92): Promise<File> {
  //Decodifica la imagen a un bitmap manipulable
  const bitmap = await createImageBitmap(file);
  //Crea un canvas del mismo tamaño que la imagen original
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo obtener el contexto de canvas');
  //Dibuja la imagen en el canvas
  ctx.drawImage(bitmap, 0, 0);
  //Mantien PNG si el original tambien es PNG, de lo contrario normaliza todo a JPEG
  const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const extension = outputType === 'image/png' ? 'png' : 'jpg';
  //Convierte el contenido del canas a un Blob con el tipo y calidad indicados
  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo generar el blob'))),
      outputType,
      quality
    );
  });
  //Genera el nuevo nombre de archivo reemplazando la extensión original
  const newName = file.name.replace(/\.[^.]+$/, '') + `.${extension}`;
  //Devuelve un nuevo objeto File con el Blob normalizado
  return new File([blob], newName, { type: outputType });
}