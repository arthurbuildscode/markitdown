/*
 * twain-scan — acquisition d'une image par un scanner TWAIN (L'Atelier d'Olivier).
 *
 *   twain-scan.exe <sortie.bmp>
 *
 * Ouvre le gestionnaire de sources TWAIN de Windows, laisse choisir le scanner, affiche
 * l'interface du pilote, puis écrit l'image numérisée au format BMP.
 *
 * Codes de sortie : 0 = image écrite, 2 = annulé par l'utilisateur, 3 = TWAIN absent,
 * 4 = aucun scanner utilisable, 5 = échec du transfert, 6 = écriture impossible, 1 = usage.
 *
 * Programme 32 bits : la grande majorité des pilotes TWAIN sont 32 bits, et le gestionnaire
 * fourni avec Windows (twain_32.dll) l'est aussi. Compilation :
 *   i686-w64-mingw32-gcc -O2 -municode -mwindows -o bin/twain-scan.exe native/twain-scan.c
 */
#include <windows.h>
#include <stdio.h>

/* --- Sous-ensemble de l'interface TWAIN (spécification publique, twain.org) --- */
#pragma pack(push, 2)
typedef unsigned short TW_UINT16;
typedef unsigned long TW_UINT32;
typedef unsigned short TW_BOOL;
typedef char TW_STR32[34];
typedef struct { TW_UINT16 MajorNum, MinorNum, Language, Country; TW_STR32 Info; } TW_VERSION;
typedef struct {
  TW_UINT32 Id;
  TW_VERSION Version;
  TW_UINT16 ProtocolMajor, ProtocolMinor;
  TW_UINT32 SupportedGroups;
  TW_STR32 Manufacturer, ProductFamily, ProductName;
} TW_IDENTITY;
typedef struct { TW_BOOL ShowUI; TW_BOOL ModalUI; HANDLE hParent; } TW_USERINTERFACE;
typedef struct { void *pEvent; TW_UINT16 TWMessage; } TW_EVENT;
typedef struct { TW_UINT16 Count; TW_UINT32 EOJ; } TW_PENDINGXFERS;
#pragma pack(pop)

typedef TW_UINT16 (PASCAL *DSMENTRYPROC)(TW_IDENTITY *, TW_IDENTITY *, TW_UINT32, TW_UINT16, TW_UINT16, void *);

#define DG_CONTROL 0x0001L
#define DG_IMAGE 0x0002L
#define DAT_EVENT 0x0002
#define DAT_IDENTITY 0x0003
#define DAT_PARENT 0x0004
#define DAT_PENDINGXFERS 0x0005
#define DAT_USERINTERFACE 0x0009
#define DAT_IMAGENATIVEXFER 0x0104
#define MSG_NULL 0x0000
#define MSG_GET 0x0001
#define MSG_RESET 0x0007
#define MSG_XFERREADY 0x0101
#define MSG_CLOSEDSREQ 0x0102
#define MSG_OPENDSM 0x0301
#define MSG_CLOSEDSM 0x0302
#define MSG_OPENDS 0x0401
#define MSG_CLOSEDS 0x0402
#define MSG_USERSELECT 0x0403
#define MSG_DISABLEDS 0x0501
#define MSG_ENABLEDS 0x0502
#define MSG_PROCESSEVENT 0x0601
#define MSG_ENDXFER 0x0701
#define TWRC_SUCCESS 0
#define TWRC_CANCEL 3
#define TWRC_DSEVENT 4
#define TWRC_XFERDONE 6

static int write_bmp(const wchar_t *path, HGLOBAL dib) {
  BITMAPINFOHEADER *header = (BITMAPINFOHEADER *)GlobalLock(dib);
  if (!header) return 0;
  DWORD colors = header->biClrUsed;
  if (colors == 0 && header->biBitCount <= 8) colors = 1u << header->biBitCount;
  DWORD palette = colors * sizeof(RGBQUAD);
  if (header->biCompression == BI_BITFIELDS && header->biSize == sizeof(BITMAPINFOHEADER)) palette += 12;
  LONG height = header->biHeight < 0 ? -header->biHeight : header->biHeight;
  DWORD row = ((header->biWidth * header->biBitCount + 31) / 32) * 4;
  DWORD pixels = header->biSizeImage ? header->biSizeImage : row * (DWORD)height;
  DWORD total = header->biSize + palette + pixels;
  SIZE_T available = GlobalSize(dib);
  if (available && total > available) total = (DWORD)available;

  BITMAPFILEHEADER file;
  ZeroMemory(&file, sizeof(file));
  file.bfType = 0x4D42;
  file.bfOffBits = sizeof(file) + header->biSize + palette;
  file.bfSize = sizeof(file) + total;

  int ok = 0;
  HANDLE out = CreateFileW(path, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
  if (out != INVALID_HANDLE_VALUE) {
    DWORD written = 0;
    ok = WriteFile(out, &file, sizeof(file), &written, NULL) && WriteFile(out, header, total, &written, NULL) && written == total;
    CloseHandle(out);
  }
  GlobalUnlock(dib);
  return ok;
}

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE previous, PWSTR commandLine, int show) {
  (void)previous; (void)commandLine; (void)show;
  int argc = 0;
  wchar_t **argv = CommandLineToArgvW(GetCommandLineW(), &argc);
  if (!argv || argc < 2) return 1;
  const wchar_t *output = argv[1];

  HMODULE library = LoadLibraryW(L"TWAINDSM.dll");
  if (!library) library = LoadLibraryW(L"twain_32.dll");
  if (!library) return 3;
  DSMENTRYPROC dsm = (DSMENTRYPROC)GetProcAddress(library, MAKEINTRESOURCEA(1));
  if (!dsm) dsm = (DSMENTRYPROC)GetProcAddress(library, "DSM_Entry");
  if (!dsm) return 3;

  /* Fenêtre invisible servant de parent aux dialogues du pilote. */
  HWND window = CreateWindowExW(WS_EX_TOOLWINDOW, L"STATIC", L"Numérisation — L'Atelier d'Olivier", WS_POPUP,
                                CW_USEDEFAULT, CW_USEDEFAULT, 1, 1, NULL, NULL, instance, NULL);
  if (!window) return 3;
  SetForegroundWindow(window);

  TW_IDENTITY app;
  ZeroMemory(&app, sizeof(app));
  app.Version.MajorNum = 1;
  app.Version.Language = 9;  /* TWLG_FRENCH */
  app.Version.Country = 33;  /* TWCY_FRANCE */
  lstrcpyA(app.Version.Info, "1.1");
  app.ProtocolMajor = 1;
  app.ProtocolMinor = 9;
  app.SupportedGroups = DG_CONTROL | DG_IMAGE;
  lstrcpyA(app.Manufacturer, "Famille DENISE");
  lstrcpyA(app.ProductFamily, "Atelier Olivier");
  lstrcpyA(app.ProductName, "L'Atelier d'Olivier");

  int result = 4;
  int dsmOpen = 0, sourceOpen = 0, enabled = 0;
  TW_IDENTITY source;
  ZeroMemory(&source, sizeof(source));

  if (dsm(&app, NULL, DG_CONTROL, DAT_PARENT, MSG_OPENDSM, &window) != TWRC_SUCCESS) { result = 3; goto cleanup; }
  dsmOpen = 1;

  TW_UINT16 rc = dsm(&app, NULL, DG_CONTROL, DAT_IDENTITY, MSG_USERSELECT, &source);
  if (rc == TWRC_CANCEL) { result = 2; goto cleanup; }
  if (rc != TWRC_SUCCESS) { result = 4; goto cleanup; }

  if (dsm(&app, NULL, DG_CONTROL, DAT_IDENTITY, MSG_OPENDS, &source) != TWRC_SUCCESS) { result = 4; goto cleanup; }
  sourceOpen = 1;

  TW_USERINTERFACE ui;
  ui.ShowUI = TRUE;
  ui.ModalUI = TRUE;
  ui.hParent = window;
  rc = dsm(&app, &source, DG_CONTROL, DAT_USERINTERFACE, MSG_ENABLEDS, &ui);
  if (rc == TWRC_CANCEL) { result = 2; goto cleanup; }
  if (rc != TWRC_SUCCESS) { result = 4; goto cleanup; }
  enabled = 1;
  result = 2; /* tant qu'aucune image n'est reçue, fermer l'interface vaut annulation */

  MSG message;
  int finished = 0;
  while (!finished && GetMessageW(&message, NULL, 0, 0) > 0) {
    TW_EVENT event;
    event.pEvent = &message;
    event.TWMessage = MSG_NULL;
    rc = dsm(&app, &source, DG_CONTROL, DAT_EVENT, MSG_PROCESSEVENT, &event);

    if (event.TWMessage == MSG_XFERREADY) {
      HGLOBAL dib = NULL;
      TW_PENDINGXFERS pending;
      ZeroMemory(&pending, sizeof(pending));
      TW_UINT16 transfer = dsm(&app, &source, DG_IMAGE, DAT_IMAGENATIVEXFER, MSG_GET, &dib);
      if (transfer == TWRC_XFERDONE && dib) {
        result = write_bmp(output, dib) ? 0 : 6;
        GlobalFree(dib);
      } else if (transfer == TWRC_CANCEL) {
        result = 2;
        if (dib) GlobalFree(dib);
      } else {
        result = 5;
      }
      dsm(&app, &source, DG_CONTROL, DAT_PENDINGXFERS, MSG_ENDXFER, &pending);
      if (pending.Count != 0) dsm(&app, &source, DG_CONTROL, DAT_PENDINGXFERS, MSG_RESET, &pending);
      finished = 1;
    } else if (event.TWMessage == MSG_CLOSEDSREQ) {
      finished = 1;
    }

    if (rc != TWRC_DSEVENT) {
      TranslateMessage(&message);
      DispatchMessageW(&message);
    }
  }

cleanup:
  if (enabled) {
    TW_USERINTERFACE off;
    off.ShowUI = FALSE;
    off.ModalUI = FALSE;
    off.hParent = window;
    dsm(&app, &source, DG_CONTROL, DAT_USERINTERFACE, MSG_DISABLEDS, &off);
  }
  if (sourceOpen) dsm(&app, NULL, DG_CONTROL, DAT_IDENTITY, MSG_CLOSEDS, &source);
  if (dsmOpen) dsm(&app, NULL, DG_CONTROL, DAT_PARENT, MSG_CLOSEDSM, &window);
  DestroyWindow(window);
  FreeLibrary(library);
  return result;
}
