Pod::Spec.new do |s|
  s.name = 'HoppinHinge'
  s.version = '0.1.0'
  s.summary = 'Hoppin hinge input'
  s.description = 'Local iPhone Duo hinge input'
  s.homepage = 'https://github.com/alperenc/Hoppin'
  s.license = { :type => 'MIT' }
  s.author = 'Hoppin'
  s.source = { :path => '.' }
  s.platform = :ios, '16.4'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.swift_version = '5.9'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
