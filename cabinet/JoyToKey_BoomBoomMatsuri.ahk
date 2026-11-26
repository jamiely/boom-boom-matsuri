; Vermilion: Boom Boom Matsuri gives every cabinet button its own key (BoomBoomMatsuri.cfg):
;   Joystick 1 Button 7 (P1 huge) = F, Joystick 2 Button 7 (P2 huge) = J,
;   Joystick 1 Button 5 (P1 start) = C, Joystick 2 Button 5 (P2 start) = V.
; Hold either start for 1.5 seconds to exit. Logical KeyWait is required for JoyToKey's injected, rather than
; physical, keyboard state. Stop the profile and release its keys after the game exits.
; Install: C:\arcade\Boom Boom Matsuri\JoyToKey_BoomBoomMatsuri.ahk, profile in Documents\JoyToKey.
#NoEnv
#SingleInstance Force
Run, "C:\Program Files (x86)\JoyToKey\JoyToKey.exe" "C:\Users\arcade\Documents\JoyToKey\BoomBoomMatsuri.cfg"
Process, Wait, Boom-Boom-Matsuri-0.1.0-win-x64-portable.exe, 60
if (!ErrorLevel)
{
    Process, Close, JoyToKey.exe
    SendInput, {f up}{j up}{c up}{v up}
    ExitApp
}
Process, WaitClose, Boom-Boom-Matsuri-0.1.0-win-x64-portable.exe
Process, Close, JoyToKey.exe
SendInput, {f up}{j up}{c up}{v up}
ExitApp

#IfWinActive ahk_exe Boom Boom Matsuri.exe
~c::
    KeyWait, c, L T1.5
    if (ErrorLevel)
        WinClose, ahk_exe Boom Boom Matsuri.exe
return
~v::
    KeyWait, v, L T1.5
    if (ErrorLevel)
        WinClose, ahk_exe Boom Boom Matsuri.exe
return
#IfWinActive
