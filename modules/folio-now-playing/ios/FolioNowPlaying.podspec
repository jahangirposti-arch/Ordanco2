Pod::Spec.new do |s|
  s.name = 'FolioNowPlaying'
  s.version = '1.0.0'
  s.summary = 'Animated Now Playing artwork for Ondarco'
  s.homepage = 'https://docs.expo.dev/modules/overview/'
  s.license = { :type => 'Proprietary' }
  s.author = 'Ondarco'
  s.source = { :git => '' }
  s.platform = :ios, '16.4'
  s.dependency 'ExpoAudio'
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MediaPlayer', 'AVFoundation', 'CoreImage'
  s.swift_version = '5.9'
  s.static_framework = true
  s.source_files = '**/*.swift'
end
