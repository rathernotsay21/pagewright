; Offers Pagewright in Open With for the books it reads, without making it their default app.
; Tauri's own file associations would take .txt and .pdf over from whatever opens them now, so
; tauri.windows.conf.json leaves them out and these hooks do it instead.

!define BOOK_CLASS "Pagewright.Book"

!macro OFFER_FOR EXT
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "${BOOK_CLASS}" ""
!macroend

!macro STOP_OFFERING_FOR EXT
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "${BOOK_CLASS}"
  DeleteRegKey /ifempty SHCTX "Software\Classes\.${EXT}\OpenWithProgids"
  DeleteRegKey /ifempty SHCTX "Software\Classes\.${EXT}"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Classes\${BOOK_CLASS}" "" "Book"
  WriteRegStr SHCTX "Software\Classes\${BOOK_CLASS}\Application" "ApplicationName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "Software\Classes\${BOOK_CLASS}\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
  WriteRegStr SHCTX "Software\Classes\${BOOK_CLASS}\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
  !insertmacro OFFER_FOR "epub"
  !insertmacro OFFER_FOR "mobi"
  !insertmacro OFFER_FOR "azw3"
  !insertmacro OFFER_FOR "azw"
  !insertmacro OFFER_FOR "pdf"
  !insertmacro OFFER_FOR "txt"
  !insertmacro UPDATEFILEASSOC
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    !insertmacro STOP_OFFERING_FOR "epub"
    !insertmacro STOP_OFFERING_FOR "mobi"
    !insertmacro STOP_OFFERING_FOR "azw3"
    !insertmacro STOP_OFFERING_FOR "azw"
    !insertmacro STOP_OFFERING_FOR "pdf"
    !insertmacro STOP_OFFERING_FOR "txt"
    DeleteRegKey SHCTX "Software\Classes\${BOOK_CLASS}"
    !insertmacro UPDATEFILEASSOC
  ${EndIf}
!macroend
