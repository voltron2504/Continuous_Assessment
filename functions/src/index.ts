import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { google } from "googleapis";
import * as path from "path";

// Function to get authenticated Drive client
const getDriveClient = async () => {
    // Expects the service account key in the functions directory
    const keyPath = path.join(__dirname, "../portal-storage-485413-39067e504448.json");
    const auth = new google.auth.GoogleAuth({
        keyFile: keyPath,
        scopes: ['https://www.googleapis.com/auth/drive'],
    });
    return google.drive({ version: 'v3', auth });
};

export const uploadToDrive = onCall(async (request) => {
    try {
        const { fileData, fileName, folderPath, rootFolderId } = request.data;
        const drive = await getDriveClient();

        // 1. Traverse/Create Folders
        let currentParentId = rootFolderId;
        for (const folderName of folderPath) {
            const q = `mimeType='application/vnd.google-apps.folder' and name='${folderName}' and '${currentParentId}' in parents and trashed=false`;
            const existing = await drive.files.list({ q, fields: 'files(id)' });

            if (existing.data.files && existing.data.files.length > 0) {
                currentParentId = existing.data.files[0].id!;
            } else {
                const newFolder = await drive.files.create({
                    requestBody: {
                        name: folderName,
                        mimeType: 'application/vnd.google-apps.folder',
                        parents: [currentParentId]
                    },
                    fields: 'id'
                });
                currentParentId = newFolder.data.id!;
            }
        }

        // 2. Check for Existing File to Replace
        const fileQ = `name='${fileName}' and '${currentParentId}' in parents and trashed=false`;
        const existingFile = await drive.files.list({ q: fileQ, fields: 'files(id)' });

        const buffer = Buffer.from(fileData, 'base64');
        const media = {
            mimeType: 'application/pdf',
            body: Readable.from(buffer)
        };

        // Dynamic MimeType based on extension
        if (fileName.endsWith('.xlsx')) media.mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

        if (existingFile.data.files && existingFile.data.files.length > 0) {
            // Update
            const fileId = existingFile.data.files[0].id!;
            await drive.files.update({
                fileId: fileId,
                media: media
            });
            logger.info(`Updated file: ${fileName}`);
            return { success: true, fileId, action: 'updated' };
        } else {
            // Create
            const newFile = await drive.files.create({
                requestBody: {
                    name: fileName,
                    parents: [currentParentId]
                },
                media: media,
                fields: 'id'
            });
            logger.info(`Created file: ${fileName}`);
            return { success: true, fileId: newFile.data.id, action: 'created' };
        }

    } catch (error) {
        logger.error("Drive Upload Error", error);
        throw new Error(`Upload failed: ${error}`);
    }
});

import { Readable } from "stream";
