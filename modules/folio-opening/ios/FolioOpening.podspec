Pod::Spec.new do |s|
  s.name = 'FolioOpening'
  s.version = '1.0.0'
  s.summary = 'The opening screen of Ondarco in the theme that was chosen'
  s.homepage = 'https://docs.expo.dev/modules/overview/'
  s.license = { :type => 'Proprietary' }
  s.author = 'Ondarco'
  s.source = { :git => '' }
  s.platform = :ios, '16.4'
  s.dependency 'ExpoModulesCore'
  s.swift_version = '5.9'
  s.static_framework = true
  s.source_files = '**/*.swift'
end
