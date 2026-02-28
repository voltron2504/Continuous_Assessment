
/**
 * Sync file via Billing-Free Google Apps Script Web App
 * This allows silent background sync without requiring the Faculty to log in or 
 * requiring a Firebase Blaze (paid) plan.
 */
export const syncFile = async (
    file: File | Blob,
    fileName: string,
    path: string[],
    scriptUrl: string, // Provided by Admin in Settings
    existingFileId?: string // Optional ID of existing file to update
): Promise<string> => {
    if (!scriptUrl || scriptUrl === "" || scriptUrl === "https://script.google.com/macros/s/...") {
        console.warn("Sync skipped: No Google Apps Script URL configured in Admin Settings.");
        return "";
    }

    try {
        console.log(`Syncing ${fileName} to Google Drive (via Apps Script)...`);

        // Convert Blob/File to Base64
        const reader = new FileReader();
        const base64Data = await new Promise<string>((resolve, reject) => {
            reader.onload = () => {
                const result = reader.result as string;
                // Get just the base64 part
                const base64 = result.split(',')[1];
                resolve(base64);
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });

        // Determine Mime Type
        let mimeType = 'application/pdf';
        if (fileName.endsWith('.xlsx')) {
            mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        } else if (fileName.endsWith('.json')) {
            mimeType = 'application/json';
        }

        // Send to Apps Script via POST
        // Note: We use 'cors' mode to get the response (File ID)
        const response = await fetch(scriptUrl, {
            method: 'POST',
            body: JSON.stringify({
                action: 'save',
                fileData: base64Data,
                fileName: fileName,
                folderPath: path,
                mimeType: mimeType,
                fileId: existingFileId
            })
        });

        const data = await response.json();

        if (data.status === 'success' && data.fileId) {
            console.log(`Sync Successful. Drive File ID: ${data.fileId}`);
            return data.fileId;
        } else {
            console.error("Sync Failed:", data);
            throw new Error(data.message || "Unknown error during Drive sync");
        }

    } catch (err) {
        console.error("GDrive Apps Script Sync Error:", err);
        // Fallback for "no-cors" if the script doesn't support CORS yet, though this means we can't get ID
        if (err instanceof TypeError && err.message === 'Failed to fetch') {
            console.warn("CORS Error likely. Ensure Apps Script handles OPTIONS and returns proper headers.");
        }
        throw err;
    }
};

/**
 * Retrieves file content from Google Drive via Apps Script
 */
export const getFileContent = async (
    fileId: string,
    scriptUrl: string
): Promise<any> => {
    if (!scriptUrl || !fileId) return null;

    try {
        // We append query params for GET request
        const url = `${scriptUrl}?action=read&fileId=${fileId}`;

        const response = await fetch(url);
        const data = await response.json();

        if (data.status === 'success') {
            // decipher based on type if needed, but for JSON we usually send the content directly
            // For this specific 'Pull' logic, we expect the script to return the content directly in the 'content' field
            return data.content;
        } else {
            // If file is deleted or not found
            console.error("File retrieval failed:", data.message);
            throw new Error(data.message || "File not found on Drive");
        }

    } catch (err) {
        console.error("Error fetching file from Drive:", err);
        throw err;
    }
}


/**
 * Deletes a folder on Google Drive via Apps Script
 */
export const deleteAssessmentFolder = async (
    path: string[],
    scriptUrl: string
): Promise<void> => {
    if (!scriptUrl || scriptUrl === "" || scriptUrl === "https://script.google.com/macros/s/...") {
        return;
    }

    try {
        console.log(`Deleting Drive folder at path: ${path.join(' > ')}`);
        const response = await fetch(scriptUrl, {
            method: 'POST',
            body: JSON.stringify({
                action: 'deleteFolder',
                folderPath: path
            })
        });

        const data = await response.json();
        if (data.status === 'success') {
            console.log("Drive folder deleted successfully.");
        } else {
            console.warn("Drive folder deletion failed or folder not found:", data.message);
        }
    } catch (err) {
        console.error("GDrive Apps Script Delete Error:", err);
    }
};

// Deprecated UI Helpers (Kept to prevent breaking imports elsewhere)
export const initGoogleApi = async (config: any) => { };
export const loginToGoogle = async () => { return "deprectated"; };
export const createFolder = async (name: string, pId?: string) => { return ""; };
