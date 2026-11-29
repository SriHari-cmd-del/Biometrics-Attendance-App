import { StyleSheet } from "react-native";

export default StyleSheet.create({
    container:{
        marginTop:24,
    },
    label:{
        fontSize:15,
        color:'#334155',
        fontWeight:'600',
        marginBottom:10
    },
    inputContainer:{
        flexDirection:'row',
        alignItems:'center',
        borderWidth:1,
        borderColor:'#CBD5E1',
        borderRadius:18,
        overflow:'hidden',
        backgroundColor: '#FFFFFF',
    },
    countryCode:{
        paddingHorizontal: 18,
        color:'#0F172A',
        fontWeight:'700',
    },
    input:{
        flex:1,
        paddingVertical:18,
        fontSize:16,
        color: '#0F172A',
    }
})