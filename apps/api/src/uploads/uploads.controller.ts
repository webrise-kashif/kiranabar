import {
  Controller,
  HttpCode,
  HttpStatus,
  Injectable,
  PayloadTooLargeException,
  Post,
  UploadedFile,
  UseInterceptors,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { UploadedImage } from "@kiranabar/types";
import { catchError, throwError, type Observable } from "rxjs";
import { Roles } from "../auth/decorators/roles.decorator";
import { UploadsService, type ImageFile } from "./uploads.service";

const MAX_IMAGE_MB = 5;

/** multer reports an oversized file as "File too large"; say what the limit is. */
@Injectable()
class ImageSizeLimitMessage implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          throwError(() =>
            error instanceof PayloadTooLargeException
              ? new PayloadTooLargeException(`Images can be at most ${MAX_IMAGE_MB} MB`)
              : error,
          ),
        ),
      );
  }
}

/**
 * File uploads, for any client (multipart/form-data, field "file"). Returns
 * where the file can be read; attaching it to a product or collection is a
 * separate call with that URL.
 */
@Controller("uploads")
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Roles("ADMIN", "SUPER_ADMIN")
  @Post("images")
  @HttpCode(HttpStatus.CREATED)
  // The size limit is enforced while the upload streams in, so an oversized
  // file is cut off rather than buffered in full.
  @UseInterceptors(
    ImageSizeLimitMessage,
    FileInterceptor("file", { limits: { fileSize: MAX_IMAGE_MB * 1024 * 1024, files: 1 } }),
  )
  uploadImage(@UploadedFile() file: ImageFile | undefined): Promise<UploadedImage> {
    return this.uploadsService.uploadImage(file);
  }
}
