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
import type { UploadedImage, UploadedVideo } from "@kiranabar/types";
import { catchError, throwError, type Observable } from "rxjs";
import { Roles } from "../auth/decorators/roles.decorator";
import { UploadsService, type UploadFile } from "./uploads.service";

const MAX_IMAGE_MB = 5;
/** Enough for a short product clip from a phone; longer videos belong on YouTube. */
const MAX_VIDEO_MB = 50;

/** multer reports an oversized file as "File too large"; say what the limit is. */
function sizeLimitMessage(message: string) {
  @Injectable()
  class SizeLimitMessage implements NestInterceptor {
    intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
      return next
        .handle()
        .pipe(
          catchError((error: unknown) =>
            throwError(() =>
              error instanceof PayloadTooLargeException
                ? new PayloadTooLargeException(message)
                : error,
            ),
          ),
        );
    }
  }
  return SizeLimitMessage;
}

/** Only ever one file per upload, cut off as soon as it passes the limit. */
const oneFileOf = (megabytes: number) =>
  FileInterceptor("file", { limits: { fileSize: megabytes * 1024 * 1024, files: 1 } });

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
    sizeLimitMessage(`Images can be at most ${MAX_IMAGE_MB} MB`),
    oneFileOf(MAX_IMAGE_MB),
  )
  uploadImage(@UploadedFile() file: UploadFile | undefined): Promise<UploadedImage> {
    return this.uploadsService.uploadImage(file);
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Post("videos")
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    sizeLimitMessage(`Videos can be at most ${MAX_VIDEO_MB} MB`),
    oneFileOf(MAX_VIDEO_MB),
  )
  uploadVideo(@UploadedFile() file: UploadFile | undefined): Promise<UploadedVideo> {
    return this.uploadsService.uploadVideo(file);
  }
}
