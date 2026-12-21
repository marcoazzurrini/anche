import AVFoundation
import Foundation

// The parent owns the private temporary directory and deletes it on every exit.
guard CommandLine.arguments.count == 2 else { exit(1) }
let target = URL(fileURLWithPath: CommandLine.arguments[1])
let permission = DispatchSemaphore(value: 0)
AVCaptureDevice.requestAccess(for: .audio) { granted in
    if !granted { exit(2) }
    permission.signal()
}
permission.wait()
let settings: [String: Any] = [
    AVFormatIDKey: kAudioFormatLinearPCM,
    AVSampleRateKey: 16000,
    AVNumberOfChannelsKey: 1,
    AVLinearPCMBitDepthKey: 16,
    AVLinearPCMIsFloatKey: false,
    AVLinearPCMIsBigEndianKey: false
]
guard let recorder = try? AVAudioRecorder(url: target, settings: settings),
      recorder.record(forDuration: 120) else { exit(3) }
FileHandle.standardOutput.write(Data("ready\n".utf8))
let command = readLine()
recorder.stop()
if command != "stop" {
    try? FileManager.default.removeItem(at: target)
    exit(4)
}
