Pod::Spec.new do |s|
  s.name = 'FolioAudioRoute'
  s.version = '1.0.0'
  s.summary = 'System audio output for Folio FM'
  s.homepage = 'https://docs.expo.dev/modules/overview/'
  s.license = { :type => 'Proprietary' }
  s.author = 'Folio FM'
  s.source = { :git => '' }
  s.platform = :ios, '16.4'
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVKit', 'AVFoundation', 'MediaPlayer'
  s.static_framework = true
  s.source_files = '**/*.swift'
end
