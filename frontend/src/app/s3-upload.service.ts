import { Injectable } from '@angular/core';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { environment } from '../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class S3UploadService {
  private s3Client: S3Client;
  private bucketName = environment.aws.bucket;
  private region = environment.aws.region;

  constructor() {
    this.s3Client = new S3Client({
      region: this.region,
      credentials: {
        accessKeyId: environment.aws.accessKeyId,
        secretAccessKey: environment.aws.secretAccessKey,
      },
    });
  }

  /**
   * Uploads a file to AWS S3.
   * @param file The file object from `<input type="file">`
   * @param folder The folder prefix in the bucket (e.g. 'products')
   * @returns A promise resolving to the final public URL of the uploaded image
   */
  async uploadFile(file: File, productName: string): Promise<string> {
    const timestamp = new Date().getTime();
    
    // Convert to lowercase and replace spaces with underscores
    const formattedProductName = productName.toLowerCase().replace(/\s+/g, '_');
    
    // Requested Naming Convention: lower case productname + _ + timestamp + .jpg
    const fileName = `${formattedProductName}_${timestamp}.jpg`;

    const arrayBuffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: fileName,
      Body: uint8Array,
      ContentType: file.type,
    });

    try {
      await this.s3Client.send(command);
      return `https://${this.bucketName}.s3.${this.region}.amazonaws.com/${fileName}`;
    } catch (error) {
      console.error('Error uploading file to S3', error);
      throw error;
    }
  }

  /**
   * Deletes a file from AWS S3 using its public URL.
   * @param fileUrl The full `https://` S3 URL stored in the database.
   * @returns A promise resolving to true on successful deletion
   */
  async deleteFileByUrl(fileUrl: string): Promise<boolean> {
    try {
      // e.g. https://fnpublic.s3.ap-south-1.amazonaws.com/products/174061234-image.png
      // The key is everything after amazonaws.com/
      const urlPattern = new RegExp(`https:\\/\\/.*\\.amazonaws\\.com\\/(.*)`);
      const match = fileUrl.match(urlPattern);

      if (!match || !match[1]) {
        console.warn('Could not extract S3 object key from URL:', fileUrl);
        return false;
      }

      const objectKey = match[1];

      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: objectKey,
      });

      await this.s3Client.send(command);
      return true;
    } catch (error) {
      console.error('Error deleting file from S3', error);
      // Even if there's an error, typically we just allow the user to continue rather than hard blocking
      return false;
    }
  }
}
