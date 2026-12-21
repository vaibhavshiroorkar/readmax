; Open with Readmax: puts Readmax in File Explorer's "Open with" list for
; book files. It writes OpenWithProgids only, never the extension's default
; value, so the app that opens a book on a double-click stays the user's
; choice. (Tauri's own fileAssociations write that default.)
; Keep the extensions in step with BOOK_FORMATS in src-tauri/src/books/mod.rs.

!define READMAX_PROGID "Readmax.Book"

!macro READMAX_OPEN_WITH EXT
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "${READMAX_PROGID}" ""
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\SupportedTypes" ".${EXT}" ""
!macroend

!macro READMAX_FORGET EXT
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "${READMAX_PROGID}"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Classes\${READMAX_PROGID}" "" "Book"
  WriteRegStr SHCTX "Software\Classes\${READMAX_PROGID}\DefaultIcon" "" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr SHCTX "Software\Classes\${READMAX_PROGID}\shell\open" "FriendlyAppName" "Readmax"
  WriteRegStr SHCTX "Software\Classes\${READMAX_PROGID}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "Readmax"
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  !insertmacro READMAX_OPEN_WITH "epub"
  !insertmacro READMAX_OPEN_WITH "pdf"
  !insertmacro READMAX_OPEN_WITH "cbz"
  !insertmacro READMAX_OPEN_WITH "mobi"
  !insertmacro READMAX_OPEN_WITH "azw"
  !insertmacro READMAX_OPEN_WITH "azw3"
  !insertmacro READMAX_OPEN_WITH "fb2"
  !insertmacro READMAX_OPEN_WITH "fbz"
  ; Tell Explorer the associations changed.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  !insertmacro READMAX_FORGET "epub"
  !insertmacro READMAX_FORGET "pdf"
  !insertmacro READMAX_FORGET "cbz"
  !insertmacro READMAX_FORGET "mobi"
  !insertmacro READMAX_FORGET "azw"
  !insertmacro READMAX_FORGET "azw3"
  !insertmacro READMAX_FORGET "fb2"
  !insertmacro READMAX_FORGET "fbz"
  DeleteRegKey SHCTX "Software\Classes\${READMAX_PROGID}"
  DeleteRegKey SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
