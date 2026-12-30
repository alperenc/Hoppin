# Regenerate Hoppin audit UI test target after Expo prebuild. Uses the existing
# native project and generic simulators; no different app is created.
require 'xcodeproj'
require 'pathname'
root = Pathname.new(__dir__).join('../..').realpath
project = Xcodeproj::Project.open(root.join('ios/HoppinDev.xcodeproj').to_s)
app = project.targets.find { |target| target.name == 'HoppinDev' } or abort 'HoppinDev target not found'
test = project.targets.find { |target| target.name == 'HoppinInteractionUITests' }
unless test
  test = project.new_target(:ui_test_bundle, 'HoppinInteractionUITests', :ios, '17.0')
  test.add_dependency(app)
  group = project.main_group.new_group('HoppinInteractionUITests', '../qa/ios')
  file = group.new_file('HoppinInteractionUITests.swift')
  test.source_build_phase.add_file_reference(file)
end
test.build_configurations.each do |config|
  config.build_settings.merge!({
    'PRODUCT_NAME' => 'HoppinInteractionUITests',
    'PRODUCT_MODULE_NAME' => 'HoppinInteractionUITests',
    'WRAPPER_EXTENSION' => 'xctest',
    'SKIP_INSTALL' => 'YES',
    'PRODUCT_BUNDLE_IDENTIFIER' => 'com.alperenc.hoppin.dev.interactiontests',
    'GENERATE_INFOPLIST_FILE' => 'YES',
    'SWIFT_VERSION' => '5.0',
    'TEST_TARGET_NAME' => 'HoppinDev',
    'SUPPORTED_PLATFORMS' => 'iphonesimulator',
    'TARGETED_DEVICE_FAMILY' => '1,2',
    'CODE_SIGN_STYLE' => 'Automatic',
    'IPHONEOS_DEPLOYMENT_TARGET' => '17.0',
    'ENABLE_TESTABILITY' => 'YES',
  })
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.add_test_target(test)
scheme.set_launch_target(app)
scheme.test_action.build_configuration = 'Release'
scheme.save_as(project.path, 'HoppinInteractionAudit', true)
puts 'Prepared existing project UI-test target and separate audit-only scheme.'
