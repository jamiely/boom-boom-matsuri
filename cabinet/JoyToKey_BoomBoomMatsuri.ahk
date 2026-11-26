; Vermilion: Boom Boom Matsuri gives every cabinet button its own key (BoomBoomMatsuri.cfg):
;   Joystick 1 Button 7 (P1 huge) = F, Joystick 2 Button 7 (P2 huge) = J,
;   Joystick 1 Button 5 (P1 start) = C, Joystick 2 Button 5 (P2 start) = V.
; Hold one start alone for 1.5 seconds to exit. Holding both starts is the game's operator chord (3 s on the title
; opens calibration), so it never exits. Logical KeyWait/GetKeyState are required for JoyToKey's injected, rather
; than physical, keyboard state. Stop the profile and release its keys after the game exits.
; Install: C:\arcade\Boom Boom Matsuri\JoyToKey_BoomBoomMatsuri.ahk, profile in Documents\JoyToKey.
; The hook follows the game's own process, "Boom Boom Matsuri.exe", which electron-builder's portable launcher
; starts under that stable name, so a renamed or updated portable exe does not break it.
#NoEnv
#SingleInstance Force
Run, "C:\Program Files (x86)\JoyToKey\JoyToKey.exe" "C:\Users\arcade\Documents\JoyToKey\BoomBoomMatsuri.cfg"
Process, Wait, Boom Boom Matsuri.exe, 60
if (!ErrorLevel)
{
    Process, Close, JoyToKey.exe
    SendInput, {f up}{j up}{c up}{v up}
    ExitApp
}
Process, WaitClose, Boom Boom Matsuri.exe
Process, Close, JoyToKey.exe
SendInput, {f up}{j up}{c up}{v up}
ExitApp

ExitIfHeldAlone(key, other)
{
    KeyWait, %key%, L T1.5
    if (ErrorLevel && !GetKeyState(other))
        WinClose, ahk_exe Boom Boom Matsuri.exe
}

#IfWinActive ahk_exe Boom Boom Matsuri.exe
~c::ExitIfHeldAlone("c", "v")
~v::ExitIfHeldAlone("v", "c")
#IfWinActive
