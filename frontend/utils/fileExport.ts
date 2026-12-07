import { Alert, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export interface ExportFileOptions {
  base64: string;
  filename: string;
  mimeType: string;
  dialogTitle?: string;
  webSuccessMessage?: string;
}

export const exportBase64Document = async ({
  base64,
  filename,
  mimeType,
  dialogTitle = 'Share Document',
  webSuccessMessage,
}: ExportFileOptions): Promise<void> => {
  if (!base64) {
    throw new Error('Server did not return file content.');
  }

  if (Platform.OS === 'web') {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(blobUrl);
    if (webSuccessMessage) {
      Alert.alert('Exported', webSuccessMessage);
    }
    return;
  }

  const fileUri = `${FileSystem.documentDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType,
      dialogTitle,
    });
  } else {
    Alert.alert('Saved', `Document saved to ${filename}`);
  }
};
